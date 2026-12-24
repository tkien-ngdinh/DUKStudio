"use strict";

const { Router } = require("express");
const { z } = require("zod");
const env = require("../config/env");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");
const { validate } = require("../middleware/validate");
const {
  assertBookingTransition,
  loadBookingTransitionState,
} = require("../services/booking-state");
const { checkClash } = require("../services/clash");
const { reminderDueAt } = require("../services/reminder");
const { buildPaymentUrl, toOffsetIso, verifyReturn } = require("../services/vnpay");
const { lockScheduleResources } = require("./bookings");

const DEPOSIT_PERCENTAGE = 30;
const REMAINING_PERCENTAGE = 70;
const PAYMENT_METHODS = ["bank_transfer", "vnpay", "momo"];

function requiredString(message) {
  return z.string({ error: message }).min(1, message);
}

// Unknown keys (amount, status, ...) are stripped: the server never reads them.
const paymentSchema = z.object({
  bookingId: requiredString("Booking ID is required"),
  paymentMethod: requiredString("Payment method is required").refine(
    (value) => value === "" || PAYMENT_METHODS.includes(value),
    `Payment method must be one of ${PAYMENT_METHODS.join(", ")}`,
  ),
});

// Loose and untrimmed: every vnp_* value must reach the signature check unchanged.
const returnSchema = z.looseObject({
  vnp_TxnRef: requiredString("Transaction reference is required"),
  vnp_Amount: requiredString("Amount is required"),
  vnp_ResponseCode: requiredString("Response code is required"),
  vnp_TransactionStatus: requiredString("Transaction status is required"),
  vnp_SecureHash: requiredString("Signature is required"),
});

function gatewayConfig() {
  const config = {
    tmnCode: env.VNP_TMN_CODE,
    hashSecret: env.VNP_HASH_SECRET,
    url: env.VNP_URL,
    returnUrl: env.VNP_RETURN_URL,
  };
  if (Object.values(config).some((value) => !value?.trim())) {
    const message = "VNP_TMN_CODE, VNP_HASH_SECRET, VNP_URL and VNP_RETURN_URL must be set.";
    console.error(message);
    throw new Error(message);
  }
  return config;
}

async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original failure for the shared error handler.
    }
    throw error;
  } finally {
    client.release();
  }
}

// The row lock is taken first, in the same order as PATCH /api/bookings/:id
// (booking row, then schedule advisory locks), so the two paths cannot deadlock.
async function lockBooking(client, column, value) {
  const { rows } = await client.query(
    `SELECT id, code, customer_id, package_id, status, deposit_vnd, remaining_vnd,
            to_char(shoot_date, 'YYYY-MM-DD') AS shoot_date,
            to_char(shoot_start, 'HH24:MI') AS shoot_start,
            to_char(makeup_start, 'HH24:MI') AS makeup_start,
            photographer_id, makeup_staff_id, room_id
     FROM bookings
     WHERE ${column === "id" ? "id" : "code"} = $1
     FOR UPDATE`,
    [value],
  );
  return rows[0];
}

function assertOwner(auth, customerId) {
  if (auth.role !== "customer" || auth.userId !== customerId) {
    throw new ApiError(403, "Access denied. Only the booking owner can initiate payment");
  }
}

// Deposit and remaining checkouts share the lookup, ownership, active-transaction and signing steps.
async function createCheckout(client, req, now, kind) {
  const { bookingId, paymentMethod } = req.body;
  const booking = bookingId.includes("\0")
    ? undefined
    : await lockBooking(client, "code", bookingId);
  if (!booking) throw new ApiError(404, `Booking ${bookingId} not found`);
  assertOwner(req.auth, booking.customer_id);

  if (kind === "deposit") {
    if (booking.status !== "Chờ cọc 30%") {
      throw new ApiError(409, "This booking is not waiting for a deposit");
    }
  } else {
    // R6: the single transition table decides whether the balance can be paid yet.
    assertBookingTransition(
      await loadBookingTransitionState(client, booking.id),
      "initiate_remaining",
    );
  }

  await client.query(
    `UPDATE payments SET status = 'expired'
     WHERE booking_id = $1 AND kind = $2 AND status = 'pending' AND expires_at <= $3`,
    [booking.id, kind, now],
  );
  const { rows: blocking } = await client.query(
    `SELECT status, expires_at FROM payments
     WHERE booking_id = $1 AND kind = $2
       AND status IN ('pending', 'paid', 'paid_unapplied', 'reconciliation_pending')`,
    [booking.id, kind],
  );
  if (blocking.length > 0) {
    const pending = blocking.find((row) => row.status === "pending" && row.expires_at);
    if (pending) {
      throw new ApiError(
        409,
        `A ${kind} payment is already pending until ${toOffsetIso(pending.expires_at)}. Continue the existing payment.`,
      );
    }
    throw new ApiError(
      409,
      `A ${kind} payment for this booking has already been received or is being checked`,
    );
  }

  const amount = kind === "deposit" ? booking.deposit_vnd : booking.remaining_vnd;
  const checkout = buildPaymentUrl({
    config: gatewayConfig(),
    clock: () => now,
    amountVnd: amount,
    orderInfo: `${kind === "deposit" ? "Deposit" : "Remaining"} ${booking.code}`,
    ipAddr: req.ip || "127.0.0.1",
  });
  await client.query(
    `INSERT INTO payments
       (txn_ref, booking_id, kind, amount_vnd, payment_method, redirect_url, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      checkout.txnRef,
      booking.id,
      kind,
      amount,
      paymentMethod,
      checkout.url,
      checkout.expiresAt,
      now,
    ],
  );

  return {
    transactionId: checkout.txnRef,
    bookingId: booking.code,
    type: kind,
    amount,
    percentage: kind === "deposit" ? DEPOSIT_PERCENTAGE : REMAINING_PERCENTAGE,
    status: "pending",
    expiresAt: checkout.expiresAt,
    redirectUrl: checkout.url,
  };
}

// vnp_PayDate is yyyyMMddHHmmss in Vietnam time; null when missing or not a real instant.
function parsePayDate(value) {
  const parts = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/u.exec(value ?? "");
  if (!parts) return null;
  const [, year, month, day, hour, minute, second] = parts;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}+07:00`);
  if (Number.isNaN(date.getTime())) return null;
  return toOffsetIso(date).replace(/\D/gu, "").startsWith(value) ? date : null;
}

function checkSlot(client, booking) {
  return checkClash(
    {
      date: booking.shoot_date,
      time: booking.shoot_start,
      packageId: booking.package_id,
      makeupArtistId: booking.makeup_staff_id ?? undefined,
      photographerId: booking.photographer_id,
      roomId: booking.room_id ?? undefined,
      ignoreBookingId: booking.code,
    },
    { client },
  );
}

async function confirmSlot(client, booking, now) {
  await client.query("UPDATE bookings SET status = 'Đã đặt lịch' WHERE id = $1", [booking.id]);

  const jobs = [["photographer", booking.photographer_id]];
  if (booking.makeup_staff_id) jobs.push(["makeup", booking.makeup_staff_id]);
  for (const [kind, staffId] of jobs) {
    await client.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status, updated_at)
       VALUES ($1, $2, $3, $4, 'Chưa bắt đầu', $5)
       ON CONFLICT (booking_id, kind) DO NOTHING`,
      [`job-${booking.code}-${kind}`, booking.id, staffId, kind, now],
    );
  }

  const dueAt = await reminderDueAt(
    client,
    booking.shoot_date,
    booking.makeup_start ?? booking.shoot_start,
  );
  await client.query(
    `INSERT INTO reminders (booking_id, due_at) VALUES ($1, $2)
     ON CONFLICT (booking_id) DO UPDATE SET due_at = EXCLUDED.due_at`,
    [booking.id, dueAt],
  );
}

// Decides what a verified deposit result means, applying the slot when it wins.
async function resolveOutcome(client, booking, payment, params, now) {
  const { vnp_ResponseCode: responseCode, vnp_TransactionStatus: transactionStatus } = params;
  if (responseCode !== "00" || transactionStatus !== "00") {
    const terminal = transactionStatus === "02" && !["00", "07"].includes(responseCode);
    return terminal ? "failed" : "reconciliation_pending";
  }

  const paidAt = parsePayDate(params.vnp_PayDate);
  if (!paidAt) return "reconciliation_pending";
  if (paidAt > payment.expires_at) return "received_late";

  return payment.kind === "remaining"
    ? resolveRemaining(client, booking)
    : resolveDeposit(client, booking, now);
}

// A timely remaining capture applies only when the R6 table still allows it;
// anything else (already settled, cancelled) is kept as an extra capture.
async function resolveRemaining(client, booking) {
  const state = await loadBookingTransitionState(client, booking.id);
  try {
    assertBookingTransition(state, "confirm_remaining");
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return "captured_extra";
    throw error;
  }
  return "paid";
}

async function resolveDeposit(client, booking, now) {
  const { rows: captured } = await client.query(
    `SELECT 1 FROM payments
     WHERE booking_id = $1 AND kind = 'deposit' AND status IN ('paid', 'paid_unapplied')`,
    [booking.id],
  );
  if (captured.length > 0 || booking.status !== "Chờ cọc 30%") return "captured_extra";

  await lockScheduleResources(client, booking.shoot_date, [
    booking.photographer_id,
    booking.makeup_staff_id,
    booking.room_id,
  ]);
  const slot = await checkSlot(client, booking);
  if (slot.invalid || slot.clash) return "paid_unapplied";

  await confirmSlot(client, booking, now);
  return "paid";
}

async function describeResult(client, bookingId, payment, alreadyApplied) {
  const booking = await lockBooking(client, "id", bookingId);
  const { rows } = await client.query(
    "SELECT kind FROM payments WHERE booking_id = $1 AND status = 'paid'",
    [bookingId],
  );
  const paid = new Set(rows.map((row) => row.kind));
  let paymentStatus = "Chưa cọc";
  if (paid.has("deposit")) paymentStatus = "Đã cọc 30%";
  if (paid.has("remaining")) paymentStatus = "Đã thanh toán đủ";

  const result = {
    already_applied: alreadyApplied,
    payment: {
      transactionId: payment.txn_ref,
      bookingId: booking.code,
      type: payment.kind,
      amount: payment.amount_vnd,
      status: payment.status,
    },
    booking: { id: booking.code, status: booking.status, paymentStatus },
  };
  if (alreadyApplied) result.booking.date = booking.shoot_date;
  if (paid.has("remaining")) result.booking.selectionLocked = true;

  if (payment.status === "failed") {
    result.message = "Payment cancelled or failed; you can retry.";
    result.retryable = true;
  } else if (payment.status === "reconciliation_pending") {
    result.retryable = false;
  } else if (payment.status === "received_late") {
    result.message = "Payment was received after its deadline and was not applied to the booking.";
  } else if (payment.status === "paid_unapplied") {
    const slot = await checkSlot(client, booking);
    result.slot_conflict = true;
    result.booking.unappliedDeposit = {
      transactionId: payment.txn_ref,
      amount: payment.amount_vnd,
      receivedAt: payment.provider_paid_at?.toISOString() ?? null,
    };
    // The slot may be free again by the time of a replay; the deposit is still unapplied.
    result.explanation = slot.clash
      ? slot.explanation
      : "Đã nhận tiền cọc nhưng lịch chưa được giữ, studio sẽ liên hệ để đổi giờ hoặc xác nhận lại.";
    result.suggestions = slot.suggestions ?? [];
  }
  return result;
}

async function applyReturn(client, req, now) {
  const params = req.body;
  const txnRef = params.vnp_TxnRef;
  const found = txnRef.includes("\0")
    ? undefined
    : (await client.query("SELECT booking_id FROM payments WHERE txn_ref = $1", [txnRef])).rows[0];
  if (!found) throw new ApiError(404, "Transaction not found");

  const booking = await lockBooking(client, "id", found.booking_id);
  assertOwner(req.auth, booking.customer_id);
  const {
    rows: [payment],
  } = await client.query("SELECT * FROM payments WHERE txn_ref = $1 FOR UPDATE", [txnRef]);

  if (params.vnp_Amount !== String(payment.amount_vnd * 100)) {
    throw new ApiError(400, "Payment amount does not match booking", {
      vnp_Amount: "Amount does not match expected booking amount",
    });
  }
  // Expired and unresolved checkouts can still receive their first conclusive result.
  if (!["pending", "expired", "reconciliation_pending"].includes(payment.status)) {
    return describeResult(client, booking.id, payment, true);
  }

  const status = await resolveOutcome(client, booking, payment, params, now);
  if (status === payment.status) return describeResult(client, booking.id, payment, true);

  const {
    rows: [updated],
  } = await client.query(
    `UPDATE payments SET status = $1, provider_paid_at = $2, processed_at = $3
     WHERE txn_ref = $4
     RETURNING *`,
    [status, parsePayDate(params.vnp_PayDate), now, txnRef],
  );
  return describeResult(client, booking.id, updated, false);
}

// The payment clock is real time: gateway deadlines must never follow APP_NOW.
function createPaymentsRouter({ paymentClock = () => new Date() } = {}) {
  const router = Router();

  router.post(
    "/deposit",
    requireAuth,
    validate(paymentSchema, "body", "Invalid payment payload"),
    async (req, res, next) => {
      try {
        const payment = await withTransaction((client) =>
          createCheckout(client, req, paymentClock(), "deposit"),
        );
        return res.status(200).json({ payment });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.post(
    "/remaining",
    requireAuth,
    validate(paymentSchema, "body", "Invalid payment payload"),
    async (req, res, next) => {
      try {
        const payment = await withTransaction((client) =>
          createCheckout(client, req, paymentClock(), "remaining"),
        );
        return res.status(200).json({ payment });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.post(
    "/vnpay/return",
    requireAuth,
    validate(returnSchema, "body", "Invalid VNPay return payload"),
    async (req, res, next) => {
      try {
        // Nothing is read or written until the signature is verified.
        if (!verifyReturn(req.body, gatewayConfig())) {
          throw new ApiError(400, "Invalid VNPay signature", {
            vnp_SecureHash: "Signature verification failed",
          });
        }
        const result = await withTransaction((client) => applyReturn(client, req, paymentClock()));
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },
  );

  return router;
}

module.exports = { createPaymentsRouter };
