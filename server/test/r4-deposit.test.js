"use strict";

// Dummy sandbox settings, set before the app (and src/config/env.js) is loaded.
process.env.APP_NOW = "2026-10-23T14:00";
process.env.VNP_TMN_CODE = "TESTTMN1";
process.env.VNP_HASH_SECRET = "test-only-hash-secret";
process.env.VNP_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
process.env.VNP_RETURN_URL = "http://localhost:4173/thanh-toan/ket-qua";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

const SLOT = {
  date: "2026-10-24",
  makeup: "13:00 - 14:00",
  shoot: "14:00 - 16:00",
  room: "Phòng B",
};

function sign(params) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto
    .createHmac("sha512", process.env.VNP_HASH_SECRET)
    .update(payload, "utf8")
    .digest("hex");
}

function checkoutParams(payment) {
  return Object.fromEntries(new URL(payment.redirectUrl).searchParams);
}

// The callback VNPay would send for this checkout, paid at the instant it was created.
function signedReturn(payment, overrides = {}) {
  const checkout = checkoutParams(payment);
  const params = {
    vnp_Amount: checkout.vnp_Amount,
    vnp_BankCode: "NCB",
    vnp_OrderInfo: checkout.vnp_OrderInfo,
    vnp_PayDate: checkout.vnp_CreateDate,
    vnp_ResponseCode: "00",
    vnp_TmnCode: checkout.vnp_TmnCode,
    vnp_TransactionNo: "14000001",
    vnp_TransactionStatus: "00",
    vnp_TxnRef: checkout.vnp_TxnRef,
    ...overrides,
  };
  return { ...params, vnp_SecureHash: sign(params) };
}

function vnpDateToMillis(value) {
  const [, y, mo, d, h, mi, s] = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/u.exec(value);
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}+07:00`);
}

async function createBooking(api, adminToken, customerToken, conversationId) {
  const proposed = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: "POST",
    body: SLOT,
  });
  assert.equal(proposed.status, 200, "setup: propose-time");
  const accepted = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId: proposed.body.proposal.id },
  });
  assert.equal(accepted.status, 200, "setup: respond-proposal");
  const created = await api(adminToken)("/bookings", { method: "POST", body: { conversationId } });
  assert.equal(created.status, 201, "setup: create booking");
  return created.body.booking.id;
}

function postDeposit(api, token, body) {
  return api(token)("/payments/deposit", { method: "POST", body });
}

async function startDeposit(api, token, bookingId) {
  const response = await postDeposit(api, token, { bookingId, paymentMethod: "vnpay" });
  assert.equal(response.status, 200, `POST /api/payments/deposit for ${bookingId}`);
  return response.body.payment;
}

function sendReturn(api, token, body) {
  return api(token)("/payments/vnpay/return", { method: "POST", body });
}

async function paymentRows(bookingId) {
  const { rows } = await pool.query(
    `SELECT p.txn_ref, p.kind, p.amount_vnd, p.status
     FROM payments p JOIN bookings b ON b.id = p.booking_id
     WHERE b.code = $1 ORDER BY p.created_at, p.txn_ref`,
    [bookingId],
  );
  return rows;
}

async function sideEffects(bookingId) {
  const jobs = await pool.query(
    `SELECT j.kind, j.staff_id FROM staff_jobs j JOIN bookings b ON b.id = j.booking_id
     WHERE b.code = $1 ORDER BY j.kind`,
    [bookingId],
  );
  const reminders = await pool.query(
    "SELECT r.due_at FROM reminders r JOIN bookings b ON b.id = r.booking_id WHERE b.code = $1",
    [bookingId],
  );
  return { jobs: jobs.rows, reminders: reminders.rows };
}

async function readBooking(api, token, bookingId) {
  const response = await api(token)(`/bookings/${bookingId}`);
  assert.equal(response.status, 200);
  return response.body.booking;
}

async function slotCheck(api, adminToken) {
  const response = await api(adminToken)("/schedule/clash-check", {
    method: "POST",
    body: {
      date: SLOT.date,
      time: "14:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    },
  });
  assert.equal(response.status, 200);
  return response.body;
}

async function setup(t) {
  const { api, login } = await startApp(t);
  const [thao, linh, customer2, tuan] = await Promise.all([
    login("thao"),
    login("linh"),
    login("customer2"),
    login("tuan"),
  ]);
  const bookingId = await createBooking(api, thao, linh, "c-linh-06");
  assert.equal(bookingId, "GS-1024");
  return { api, thao, linh, customer2, tuan, bookingId };
}

describe("R4 30% deposit (POST /api/payments/deposit)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R4 deposit success holds the slot", async (t) => {
    const { api, thao, linh, bookingId } = await setup(t);

    const payment = await startDeposit(api, linh, bookingId);
    assert.equal(payment.bookingId, bookingId);
    assert.equal(payment.type, "deposit");
    assert.equal(payment.amount, 540000);
    assert.equal(payment.percentage, 30);
    assert.equal(payment.status, "pending");

    const checkout = checkoutParams(payment);
    assert.equal(checkout.vnp_TxnRef, payment.transactionId);
    assert.equal(checkout.vnp_Amount, "54000000");
    assert.equal(checkout.vnp_ReturnUrl, process.env.VNP_RETURN_URL);
    // The payment clock is real time, not the APP_NOW story date.
    assert.ok(Math.abs(vnpDateToMillis(checkout.vnp_CreateDate) - Date.now()) < 60_000);
    assert.match(payment.expiresAt, /(?:Z|[+-]\d{2}:\d{2})$/u);
    assert.equal(Date.parse(payment.expiresAt), vnpDateToMillis(checkout.vnp_ExpireDate));

    // Starting a checkout does not hold the slot.
    assert.equal((await slotCheck(api, thao)).clash, false);

    const paid = await sendReturn(api, linh, signedReturn(payment));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.already_applied, false);
    assert.equal(paid.body.payment.status, "paid");

    const booking = await readBooking(api, linh, bookingId);
    assert.equal(booking.status, "Đã đặt lịch");
    assert.equal(booking.paymentStatus, "Đã cọc 30%");
    assert.equal((await slotCheck(api, thao)).clash, true);

    const { jobs, reminders } = await sideEffects(bookingId);
    assert.deepEqual(jobs, [
      { kind: "makeup", staff_id: "u-mai" },
      { kind: "photographer", staff_id: "u-tuan" },
    ]);
    // 24 hours before the make-up start, 2026-10-24 13:00 Vietnam time.
    assert.deepEqual(
      reminders.map((row) => row.due_at.toISOString()),
      ["2026-10-23T06:00:00.000Z"],
    );
  });

  test("R4 slot taken in the meantime stays cho_coc and says why", async (t) => {
    const { api, thao, linh, bookingId } = await setup(t);

    const conversation = await api(linh)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: SLOT.date,
        preferredTime: "14:00",
        extras: ["ex-makeup"],
        message: "Em muốn đặt gói tốt nghiệp ngày 24/10.",
      },
    });
    assert.equal(conversation.status, 201, "setup: second conversation");
    const rivalId = await createBooking(api, thao, linh, conversation.body.conversation.id);

    // Both checkouts start while the slot is still free.
    const winner = await startDeposit(api, linh, bookingId);
    const loser = await startDeposit(api, linh, rivalId);

    const first = await sendReturn(api, linh, signedReturn(winner));
    assert.equal(first.status, 200);
    assert.equal(first.body.payment.status, "paid");
    assert.equal(first.body.booking.status, "Đã đặt lịch");

    const loserReturn = signedReturn(loser, { vnp_TransactionNo: "14000002" });
    const second = await sendReturn(api, linh, loserReturn);
    assert.equal(second.status, 200);
    assert.equal(second.body.already_applied, false);
    assert.equal(second.body.slot_conflict, true);
    assert.equal(second.body.payment.status, "paid_unapplied");
    assert.equal(second.body.booking.status, "Chờ cọc 30%");
    assert.equal(second.body.booking.paymentStatus, "Chưa cọc");
    assert.equal(second.body.booking.unappliedDeposit.transactionId, loser.transactionId);
    assert.equal(second.body.booking.unappliedDeposit.amount, 540000);
    assert.equal(
      Date.parse(second.body.booking.unappliedDeposit.receivedAt),
      vnpDateToMillis(loserReturn.vnp_PayDate),
    );
    assert.match(second.body.explanation, /Mai|Tuấn|Phòng B/u);
    assert.ok(second.body.suggestions.length > 0);
    for (const suggestion of second.body.suggestions) {
      for (const key of ["time", "text", "makeup", "shoot"]) assert.ok(suggestion[key], key);
    }

    const rival = await readBooking(api, linh, rivalId);
    assert.equal(rival.status, "Chờ cọc 30%");
    assert.equal(rival.paymentStatus, "Chưa cọc");
    assert.equal(rival.unappliedDeposit.transactionId, loser.transactionId);
    assert.deepEqual(await sideEffects(rivalId), { jobs: [], reminders: [] });
    assert.equal((await readBooking(api, linh, bookingId)).status, "Đã đặt lịch");

    // Money already received: no second checkout for the losing booking.
    const again = await postDeposit(api, linh, { bookingId: rivalId, paymentMethod: "vnpay" });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "CONFLICT");
  });

  test("R4 failed payment changes nothing", async (t) => {
    const { api, thao, linh, bookingId } = await setup(t);
    const payment = await startDeposit(api, linh, bookingId);
    const before = await readBooking(api, linh, bookingId);

    const failed = await sendReturn(
      api,
      linh,
      signedReturn(payment, {
        vnp_ResponseCode: "24",
        vnp_TransactionStatus: "02",
      }),
    );
    assert.equal(failed.status, 200);
    assert.equal(failed.body.already_applied, false);
    assert.equal(failed.body.payment.status, "failed");
    assert.equal(failed.body.retryable, true);

    const after = await readBooking(api, linh, bookingId);
    assert.equal(after.status, "Chờ cọc 30%");
    assert.equal(after.paymentStatus, "Chưa cọc");
    assert.equal(after.date, before.date);
    assert.deepEqual(after.makeup, before.makeup);
    assert.deepEqual(after.shoot, before.shoot);
    assert.deepEqual(after.price, before.price);
    assert.equal(after.unappliedDeposit, undefined);
    assert.deepEqual(await sideEffects(bookingId), { jobs: [], reminders: [] });
    assert.equal((await slotCheck(api, thao)).clash, false);

    // A new attempt is allowed at once and can succeed.
    const retry = await startDeposit(api, linh, bookingId);
    assert.notEqual(retry.transactionId, payment.transactionId);
    const paid = await sendReturn(api, linh, signedReturn(retry));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
    assert.equal((await readBooking(api, linh, bookingId)).status, "Đã đặt lịch");
  });

  test("R4 deposit amount comes from the booking", async (t) => {
    const { api, linh, bookingId } = await setup(t);
    // A stored deposit that differs from 30% of the current package price.
    await pool.query(
      "UPDATE bookings SET total_vnd = 2000000, deposit_vnd = 600000, remaining_vnd = 1400000 WHERE code = $1",
      [bookingId],
    );

    const payment = await startDeposit(api, linh, bookingId);
    assert.equal(payment.amount, 600000);
    assert.equal(checkoutParams(payment).vnp_Amount, "60000000");
    assert.deepEqual(await paymentRows(bookingId), [
      {
        txn_ref: payment.transactionId,
        kind: "deposit",
        amount_vnd: 600000,
        status: "pending",
      },
    ]);
  });

  test("R4 non-owner gets 403 while the owner succeeds", async (t) => {
    const { api, thao, linh, customer2, tuan, bookingId } = await setup(t);

    // Refusals come first so that no active checkout can cause them.
    const refused = [];
    for (const token of [customer2, tuan, thao]) {
      refused.push(await postDeposit(api, token, { bookingId, paymentMethod: "vnpay" }));
    }
    const rowsAfterRefusals = await paymentRows(bookingId);

    await startDeposit(api, linh, bookingId);
    for (const response of refused) {
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, "FORBIDDEN");
    }
    assert.deepEqual(rowsAfterRefusals, []);
  });

  test("R4 unknown booking gets 404 while a real one succeeds", async (t) => {
    const { api, linh, bookingId } = await setup(t);
    await startDeposit(api, linh, bookingId);

    const missing = await postDeposit(api, linh, { bookingId: "GS-9999", paymentMethod: "vnpay" });
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, {
      error: { code: "NOT_FOUND", message: "Booking GS-9999 not found" },
    });
  });

  test("R4 missing fields get 400 while a complete request succeeds", async (t) => {
    const { api, linh, bookingId } = await setup(t);
    const cases = [
      [{}, ["bookingId", "paymentMethod"]],
      [{ bookingId: "", paymentMethod: "" }, ["bookingId", "paymentMethod"]],
      [{ paymentMethod: "vnpay" }, ["bookingId"]],
      [{ bookingId }, ["paymentMethod"]],
    ];
    const refused = [];
    for (const [body, fields] of cases) {
      refused.push([await postDeposit(api, linh, body), fields]);
    }

    await startDeposit(api, linh, bookingId);
    for (const [response, fields] of refused) {
      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, "BAD_REQUEST");
      assert.deepEqual(Object.keys(response.body.error.fields).sort(), fields);
    }
    assert.equal((await paymentRows(bookingId)).length, 1);
  });

  test("R4 second active deposit gets 409 after the first succeeds", async (t) => {
    const { api, linh, bookingId } = await setup(t);
    const payment = await startDeposit(api, linh, bookingId);

    const second = await postDeposit(api, linh, { bookingId, paymentMethod: "bank_transfer" });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, "CONFLICT");
    assert.match(second.body.error.message, /deposit/iu);
    assert.ok(second.body.error.message.includes(payment.expiresAt));
    assert.deepEqual(
      (await paymentRows(bookingId)).map((row) => row.txn_ref),
      [payment.transactionId],
    );

    // The refusal does not invalidate the first checkout.
    const paid = await sendReturn(api, linh, signedReturn(payment));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
  });

  test("R4 activePayment is shown only to the owner and only until the deadline", async (t) => {
    const { api, thao, linh, bookingId } = await setup(t);
    const payment = await startDeposit(api, linh, bookingId);

    const own = await readBooking(api, linh, bookingId);
    assert.deepEqual(own.activePayment, {
      transactionId: payment.transactionId,
      type: "deposit",
      amount: 540000,
      paymentMethod: "vnpay",
      expiresAt: payment.expiresAt,
      redirectUrl: payment.redirectUrl,
    });
    const list = await api(linh)("/bookings");
    assert.deepEqual(list.body.bookings[0].activePayment, own.activePayment);
    assert.equal((await readBooking(api, thao, bookingId)).activePayment, undefined);

    await pool.query("UPDATE payments SET expires_at = now() - interval '1 minute'");
    assert.equal((await readBooking(api, linh, bookingId)).activePayment, undefined);
  });

  test("R4 expired checkout is marked expired and a new one succeeds", async (t) => {
    const { api, linh, bookingId } = await setup(t);
    const first = await startDeposit(api, linh, bookingId);
    await pool.query("UPDATE payments SET expires_at = now() - interval '1 minute'");

    const second = await startDeposit(api, linh, bookingId);
    assert.notEqual(second.transactionId, first.transactionId);
    const statuses = Object.fromEntries(
      (await paymentRows(bookingId)).map((row) => [row.txn_ref, row.status]),
    );
    assert.equal(statuses[first.transactionId], "expired");
    assert.equal(statuses[second.transactionId], "pending");
  });

  test("R4 replay of an unapplied deposit on a freed slot does not call the slot free", async (t) => {
    const { api, thao, linh, bookingId } = await setup(t);
    const conversation = await api(linh)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: SLOT.date,
        extras: ["ex-makeup"],
        message: "Em muốn đặt gói tốt nghiệp ngày 24/10.",
      },
    });
    assert.equal(conversation.status, 201, "setup: second conversation");
    const rivalId = await createBooking(api, thao, linh, conversation.body.conversation.id);
    const winner = await startDeposit(api, linh, bookingId);
    const loser = await startDeposit(api, linh, rivalId);
    await sendReturn(api, linh, signedReturn(winner));
    const loserReturn = signedReturn(loser);
    assert.equal((await sendReturn(api, linh, loserReturn)).body.payment.status, "paid_unapplied");

    const cancelled = await api(thao)(`/bookings/${bookingId}`, {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Khách hủy lịch" },
    });
    assert.equal(cancelled.status, 200);

    const replay = await sendReturn(api, linh, loserReturn);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.already_applied, true);
    assert.equal(replay.body.slot_conflict, true);
    assert.deepEqual(replay.body.suggestions, []);
    assert.match(replay.body.explanation, /studio/iu);
    assert.doesNotMatch(replay.body.explanation, /trống/iu);
  });
});
