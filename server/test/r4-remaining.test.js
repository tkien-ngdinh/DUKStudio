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
const PREVIEW_ID = "pv-r4-remaining-1";

function sign(params, secret = process.env.VNP_HASH_SECRET) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto.createHmac("sha512", secret).update(payload, "utf8").digest("hex");
}

function checkoutParams(payment) {
  return Object.fromEntries(new URL(payment.redirectUrl).searchParams);
}

// Unsigned callback parameters for this checkout, paid at the instant it was created.
function returnParams(payment, overrides = {}) {
  const checkout = checkoutParams(payment);
  return {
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
}

function signed(params) {
  return { ...params, vnp_SecureHash: sign(params) };
}

function vnpDateToMillis(value) {
  const [, y, mo, d, h, mi, s] = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/u.exec(value);
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}+07:00`);
}

// Creates GS-1024 and settles its 30% deposit through the real signed return.
async function setup(t) {
  const { api, login } = await startApp(t);
  const [thao, linh, customer2, tuan] = await Promise.all([
    login("thao"),
    login("linh"),
    login("customer2"),
    login("tuan"),
  ]);

  const proposed = await api(thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: SLOT,
  });
  assert.equal(proposed.status, 200, "setup: propose-time");
  const accepted = await api(linh)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: proposed.body.proposal.id },
  });
  assert.equal(accepted.status, 200, "setup: respond-proposal");
  const created = await api(thao)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(created.status, 201, "setup: create booking");
  assert.equal(created.body.booking.id, "GS-1024");

  const tokens = { thao, linh, customer2, tuan };
  const postRemaining = (token, body) =>
    api(token)("/payments/remaining", { method: "POST", body });
  const sendReturn = (body) => api(linh)("/payments/vnpay/return", { method: "POST", body });
  const readBooking = async (name = "linh") => {
    const response = await api(tokens[name])("/bookings/GS-1024");
    assert.equal(response.status, 200);
    return response.body.booking;
  };

  async function payDeposit() {
    const started = await api(linh)("/payments/deposit", {
      method: "POST",
      body: { bookingId: "GS-1024", paymentMethod: "vnpay" },
    });
    assert.equal(started.status, 200, "setup: POST /api/payments/deposit for GS-1024");
    const paid = await sendReturn(signed(returnParams(started.body.payment)));
    assert.equal(paid.status, 200, "setup: deposit return");
    assert.equal(paid.body.payment.status, "paid", "setup: deposit paid");
  }

  async function completeShoot() {
    const { rowCount } = await pool.query(
      `UPDATE staff_jobs SET status = 'Hoàn thành'
       WHERE kind = 'photographer' AND booking_id = (SELECT id FROM bookings WHERE code = 'GS-1024')`,
    );
    assert.equal(rowCount, 1, "setup: photographer job exists");
  }

  async function selectPhoto() {
    const job = await pool.query(
      `SELECT j.id, j.booking_id FROM staff_jobs j JOIN bookings b ON b.id = j.booking_id
       WHERE b.code = 'GS-1024' AND j.kind = 'photographer'`,
    );
    const { id: jobId, booking_id: bookingDbId } = job.rows[0];
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ($1, $2, 'r4-remaining-1.png', 'image/png', 64)`,
      [PREVIEW_ID, jobId],
    );
    await pool.query(
      "INSERT INTO photo_selections (booking_id, notes, submitted_at) VALUES ($1, NULL, now())",
      [bookingDbId],
    );
    await pool.query("INSERT INTO selected_photos (booking_id, preview_id) VALUES ($1, $2)", [
      bookingDbId,
      PREVIEW_ID,
    ]);
  }

  return {
    api,
    tokens,
    postRemaining,
    sendReturn,
    readBooking,
    payDeposit,
    completeShoot,
    selectPhoto,
  };
}

const VALID_BODY = { bookingId: "GS-1024", paymentMethod: "vnpay" };

async function startRemaining(ctx) {
  const response = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
  assert.equal(response.status, 200, "POST /api/payments/remaining for GS-1024");
  return response.body.payment;
}

async function remainingRows() {
  const { rows } = await pool.query(
    `SELECT p.txn_ref, p.amount_vnd, p.status
     FROM payments p JOIN bookings b ON b.id = p.booking_id
     WHERE b.code = 'GS-1024' AND p.kind = 'remaining' ORDER BY p.created_at, p.txn_ref`,
  );
  return rows;
}

// Everything a refused or ignored request must leave alone.
async function snapshot() {
  const booking = await pool.query("SELECT status FROM bookings WHERE code = 'GS-1024'");
  const payments = await pool.query(
    `SELECT txn_ref, kind, amount_vnd, status, processed_at FROM payments ORDER BY txn_ref`,
  );
  const jobs = await pool.query("SELECT id, status FROM staff_jobs ORDER BY id");
  const selected = await pool.query("SELECT preview_id FROM selected_photos ORDER BY preview_id");
  return {
    booking: booking.rows[0].status,
    payments: payments.rows,
    jobs: jobs.rows,
    selected: selected.rows,
  };
}

function assertConflict(response) {
  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "CONFLICT");
}

function assertRefused(response, field) {
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "BAD_REQUEST");
  assert.ok(response.body.error.fields?.[field], `expected fields.${field}`);
}

describe("R4 70% remaining payment (POST /api/payments/remaining)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R4 remaining success returns a VNPay URL with the server-computed amount", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();

    const payment = await startRemaining(ctx);
    assert.match(payment.transactionId, /\S/u);
    assert.equal(payment.bookingId, "GS-1024");
    assert.equal(payment.type, "remaining");
    assert.equal(payment.amount, 1260000);
    assert.equal(payment.percentage, 70);
    assert.equal(payment.status, "pending");
    assert.ok(payment.redirectUrl.startsWith(`${process.env.VNP_URL}?`));

    const checkout = checkoutParams(payment);
    assert.equal(checkout.vnp_TxnRef, payment.transactionId);
    assert.equal(checkout.vnp_Amount, "126000000");
    assert.equal(checkout.vnp_ReturnUrl, process.env.VNP_RETURN_URL);
    assert.ok(checkout.vnp_SecureHash, "checkout URL is signed");
    // The payment clock is real time, not the APP_NOW story date.
    assert.ok(Math.abs(vnpDateToMillis(checkout.vnp_CreateDate) - Date.now()) < 60_000);
    assert.equal(Date.parse(payment.expiresAt), vnpDateToMillis(checkout.vnp_ExpireDate));

    assert.deepEqual(await remainingRows(), [
      {
        txn_ref: payment.transactionId,
        amount_vnd: 1260000,
        status: "pending",
      },
    ]);
    const booking = await ctx.readBooking();
    assert.equal(booking.activePayment.transactionId, payment.transactionId);
    assert.equal(booking.activePayment.type, "remaining");
    assert.equal(booking.activePayment.amount, 1260000);
  });

  test("R4 remaining amount comes from the booking", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    // A stored remainder that differs from 70% of the current package price.
    await pool.query(
      "UPDATE bookings SET total_vnd = 2000000, deposit_vnd = 600000, remaining_vnd = 1400000 WHERE code = $1",
      ["GS-1024"],
    );

    const payment = await startRemaining(ctx);
    assert.equal(payment.amount, 1400000);
    assert.equal(checkoutParams(payment).vnp_Amount, "140000000");
    assert.deepEqual(
      (await remainingRows()).map((row) => row.amount_vnd),
      [1400000],
    );
  });

  test("R4 remaining before the shoot is done gets 409 while the finished shoot succeeds", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.selectPhoto();
    const before = await snapshot();

    // Photos are selected, but the photographer job is not finished.
    const refused = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
    assertConflict(refused);
    assert.match(refused.body.error.message, /photograph|job|shoot/iu);
    assert.deepEqual(await remainingRows(), []);
    assert.deepEqual(await snapshot(), before);

    await ctx.completeShoot();
    const payment = await startRemaining(ctx);
    assert.equal(payment.amount, 1260000);
  });

  test("R4 remaining before photos are selected gets 409 while a selection succeeds", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    const before = await snapshot();

    // The shoot is done, but nothing is selected.
    const refused = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
    assertConflict(refused);
    assert.match(refused.body.error.message, /photo|select/iu);
    assert.deepEqual(await remainingRows(), []);
    assert.deepEqual(await snapshot(), before);

    await ctx.selectPhoto();
    const payment = await startRemaining(ctx);
    assert.equal(payment.amount, 1260000);
  });

  test("R4 remaining checks the shoot before the photo selection", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();

    // Neither condition is met: the first unmet one is the unfinished shoot.
    const refused = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
    assertConflict(refused);
    assert.match(refused.body.error.message, /photograph|job|shoot/iu);
    assert.deepEqual(await remainingRows(), []);

    await ctx.completeShoot();
    await ctx.selectPhoto();
    await startRemaining(ctx);
  });

  test("R4 remaining while the deposit is unpaid gets 409 while a paid deposit succeeds", async (t) => {
    const ctx = await setup(t);
    // The booking is still Chờ cọc 30%: no deposit, no jobs, no selection.
    const before = await snapshot();

    const refused = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
    assert.deepEqual(refused.body, {
      error: {
        code: "CONFLICT",
        message: "The 30% deposit must be paid before the remaining balance",
      },
    });
    assert.equal(refused.status, 409);
    assert.deepEqual(await snapshot(), before);

    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    await startRemaining(ctx);
  });

  test("R4 second remaining while one is active gets 409 and the first stays usable", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    const payment = await startRemaining(ctx);

    const second = await ctx.postRemaining(ctx.tokens.linh, {
      ...VALID_BODY,
      paymentMethod: "bank_transfer",
    });
    assertConflict(second);
    assert.ok(second.body.error.message.includes(payment.expiresAt));
    assert.deepEqual(
      (await remainingRows()).map((row) => row.txn_ref),
      [payment.transactionId],
    );

    const paid = await ctx.sendReturn(signed(returnParams(payment)));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
  });

  test("R4 remaining on a fully paid booking gets 409 and creates nothing", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    const payment = await startRemaining(ctx);
    const paid = await ctx.sendReturn(signed(returnParams(payment)));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
    const before = await snapshot();

    const again = await ctx.postRemaining(ctx.tokens.linh, VALID_BODY);
    assertConflict(again);
    assert.deepEqual(
      (await remainingRows()).map((row) => row.txn_ref),
      [payment.transactionId],
    );
    assert.deepEqual(await snapshot(), before);
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã thanh toán đủ");
  });

  test("R4 remaining ignores an amount or status sent by the client", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();

    const forged = await ctx.postRemaining(ctx.tokens.linh, {
      ...VALID_BODY,
      amount: 1000,
      percentage: 1,
      status: "paid",
      paymentStatus: "Đã thanh toán đủ",
    });
    assert.ok([200, 400].includes(forged.status), `expected 200 or 400, got ${forged.status}`);

    if (forged.status === 400) {
      assert.deepEqual(await remainingRows(), []);
      const payment = await startRemaining(ctx);
      assert.equal(payment.amount, 1260000);
    } else {
      assert.equal(forged.body.payment.amount, 1260000);
      assert.equal(forged.body.payment.status, "pending");
      assert.equal(checkoutParams(forged.body.payment).vnp_Amount, "126000000");
    }

    const rows = await remainingRows();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].amount_vnd, 1260000);
    assert.equal(rows[0].status, "pending");
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã cọc 30%");
  });

  test("R4 remaining missing fields get 400 while a complete request succeeds", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    const cases = [
      [{}, ["bookingId", "paymentMethod"]],
      [{ bookingId: "", paymentMethod: "" }, ["bookingId", "paymentMethod"]],
      [{ paymentMethod: "vnpay" }, ["bookingId"]],
      [{ bookingId: "GS-1024" }, ["paymentMethod"]],
    ];
    const refused = [];
    for (const [body, fields] of cases) {
      refused.push([await ctx.postRemaining(ctx.tokens.linh, body), fields]);
    }
    assert.deepEqual(await remainingRows(), []);

    await startRemaining(ctx);
    for (const [response, fields] of refused) {
      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, "BAD_REQUEST");
      assert.deepEqual(Object.keys(response.body.error.fields).sort(), fields);
    }
  });

  test("R4 remaining for an unknown booking gets 404 while the real one succeeds", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();

    const missing = await ctx.postRemaining(ctx.tokens.linh, {
      bookingId: "GS-9999",
      paymentMethod: "vnpay",
    });
    assert.deepEqual(missing.body, {
      error: { code: "NOT_FOUND", message: "Booking GS-9999 not found" },
    });
    assert.equal(missing.status, 404);

    await startRemaining(ctx);
  });

  test("R4 only the booking customer can pay the remaining balance", async (t) => {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    const before = await snapshot();

    const refused = [];
    for (const name of ["customer2", "tuan", "thao"]) {
      refused.push(await ctx.postRemaining(ctx.tokens[name], VALID_BODY));
    }
    const anonymous = await ctx.postRemaining(undefined, VALID_BODY);

    for (const response of refused) {
      assert.ok(
        [403, 404].includes(response.status),
        `expected 403 or 404, got ${response.status}`,
      );
    }
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.error.code, "UNAUTHORIZED");
    assert.deepEqual(await remainingRows(), []);
    assert.deepEqual(await snapshot(), before);

    // The owner succeeds, so none of the refusals above came from a missing route.
    await startRemaining(ctx);
  });
});

describe("R8 VNPay return for the 70% remaining payment", () => {
  beforeEach(async () => {
    await resetDb();
  });

  async function startPayable(t) {
    const ctx = await setup(t);
    await ctx.payDeposit();
    await ctx.completeShoot();
    await ctx.selectPhoto();
    const payment = await startRemaining(ctx);
    return { ctx, payment };
  }

  test("R8 signed remaining return marks the booking fully paid and locks the selection", async (t) => {
    const { ctx, payment } = await startPayable(t);
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã cọc 30%");

    const paid = await ctx.sendReturn(signed(returnParams(payment)));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.already_applied, false);
    assert.equal(paid.body.payment.transactionId, payment.transactionId);
    assert.equal(paid.body.payment.type, "remaining");
    assert.equal(paid.body.payment.amount, 1260000);
    assert.equal(paid.body.payment.status, "paid");
    assert.equal(paid.body.booking.status, "Đã đặt lịch");
    assert.equal(paid.body.booking.paymentStatus, "Đã thanh toán đủ");
    assert.equal(paid.body.booking.selectionLocked, true);

    const booking = await ctx.readBooking();
    assert.equal(booking.status, "Đã đặt lịch");
    assert.equal(booking.paymentStatus, "Đã thanh toán đủ");
    assert.equal(booking.activePayment, undefined);
    assert.deepEqual(booking.selectedPhotoIds, [PREVIEW_ID]);

    const { rows } = await pool.query(
      `SELECT p.kind, p.status FROM payments p JOIN bookings b ON b.id = p.booking_id
       WHERE b.code = 'GS-1024' ORDER BY p.kind`,
    );
    assert.deepEqual(rows, [
      { kind: "deposit", status: "paid" },
      { kind: "remaining", status: "paid" },
    ]);

    // R6: the selection can no longer change.
    const locked = await ctx.api(ctx.tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [PREVIEW_ID] },
    });
    assertConflict(locked);
  });

  test("R8 remaining return with a tampered amount is refused and changes nothing", async (t) => {
    const { ctx, payment } = await startPayable(t);
    const params = returnParams(payment);
    const before = await snapshot();

    // Validly signed, but not the remaining balance (the deposit amount).
    assertRefused(
      await ctx.sendReturn(signed({ ...params, vnp_Amount: "54000000" })),
      "vnp_Amount",
    );
    assert.deepEqual(await snapshot(), before);

    // Changed after signing.
    assertRefused(
      await ctx.sendReturn({ ...signed(params), vnp_Amount: "100000" }),
      "vnp_SecureHash",
    );
    assert.deepEqual(await snapshot(), before);
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã cọc 30%");

    const paid = await ctx.sendReturn(signed(params));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã thanh toán đủ");
  });

  test("R8 remaining return with a missing or wrong signature is refused", async (t) => {
    const { ctx, payment } = await startPayable(t);
    const params = returnParams(payment);
    const before = await snapshot();

    assertRefused(await ctx.sendReturn(params), "vnp_SecureHash");
    assertRefused(await ctx.sendReturn({ ...params, vnp_SecureHash: "" }), "vnp_SecureHash");
    assertRefused(
      await ctx.sendReturn({ ...params, vnp_SecureHash: sign(params, "some-other-secret") }),
      "vnp_SecureHash",
    );
    assert.deepEqual(await snapshot(), before);
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã cọc 30%");

    const paid = await ctx.sendReturn(signed(params));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
  });

  test("R8 same remaining result twice is applied once", async (t) => {
    const { ctx, payment } = await startPayable(t);
    const callback = signed(returnParams(payment));

    // Two tabs deliver the result together, then the page is reloaded.
    const together = await Promise.all([ctx.sendReturn(callback), ctx.sendReturn(callback)]);
    assert.deepEqual(
      together.map((response) => response.status),
      [200, 200],
    );
    assert.deepEqual(together.map((response) => response.body.already_applied).sort(), [
      false,
      true,
    ]);
    const applied = await snapshot();

    const replay = await ctx.sendReturn(callback);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.already_applied, true);
    assert.equal(replay.body.payment.status, "paid");
    assert.equal(replay.body.payment.type, "remaining");
    assert.equal(replay.body.booking.paymentStatus, "Đã thanh toán đủ");
    assert.equal(replay.body.booking.status, "Đã đặt lịch");

    const { rows } = await pool.query(
      "SELECT status FROM payments WHERE kind = 'remaining' ORDER BY txn_ref",
    );
    assert.deepEqual(rows, [{ status: "paid" }]);
    assert.deepEqual(await snapshot(), applied);
  });

  test("R8 second timely remaining capture is recorded as captured_extra", async (t) => {
    const { ctx, payment: first } = await startPayable(t);
    // The first checkout stops blocking, so a second one can start for the same balance.
    await pool.query("UPDATE payments SET status = 'expired' WHERE kind = 'remaining'");
    const second = await startRemaining(ctx);
    assert.notEqual(second.transactionId, first.transactionId);

    const applied = await ctx.sendReturn(signed(returnParams(first)));
    assert.equal(applied.status, 200);
    assert.equal(applied.body.payment.status, "paid");
    const afterFirst = await snapshot();

    const extra = await ctx.sendReturn(signed(returnParams(second)));
    assert.equal(extra.status, 200);
    assert.equal(extra.body.already_applied, false);
    assert.equal(extra.body.payment.transactionId, second.transactionId);
    assert.equal(extra.body.payment.type, "remaining");
    assert.equal(extra.body.payment.status, "captured_extra");
    assert.equal(extra.body.booking.paymentStatus, "Đã thanh toán đủ");
    assert.equal(extra.body.booking.selectionLocked, true);

    const statuses = Object.fromEntries(
      (await remainingRows()).map((row) => [row.txn_ref, row.status]),
    );
    assert.deepEqual(statuses, {
      [first.transactionId]: "paid",
      [second.transactionId]: "captured_extra",
    });
    // The extra capture is kept for Admin but changes nothing else.
    const after = await snapshot();
    const others = (rows) => rows.filter((row) => row.txn_ref !== second.transactionId);
    assert.deepEqual(others(after.payments), others(afterFirst.payments));
    assert.equal(after.booking, afterFirst.booking);
    assert.deepEqual(after.jobs, afterFirst.jobs);
    assert.deepEqual(after.selected, afterFirst.selected);
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã thanh toán đủ");
  });

  test("R8 late remaining payment is recorded as received_late and allows a new attempt", async (t) => {
    const { ctx, payment } = await startPayable(t);
    await pool.query(
      "UPDATE payments SET expires_at = now() - interval '1 hour' WHERE kind = 'remaining'",
    );

    const late = await ctx.sendReturn(signed(returnParams(payment)));
    assert.equal(late.status, 200);
    assert.equal(late.body.already_applied, false);
    assert.equal(late.body.payment.type, "remaining");
    assert.equal(late.body.payment.status, "received_late");
    assert.equal(late.body.booking.status, "Đã đặt lịch");
    assert.equal(late.body.booking.paymentStatus, "Đã cọc 30%");
    assert.equal(late.body.booking.selectionLocked, undefined);

    const booking = await ctx.readBooking();
    assert.equal(booking.paymentStatus, "Đã cọc 30%");
    assert.deepEqual(booking.selectedPhotoIds, [PREVIEW_ID]);
    assert.deepEqual(
      (await remainingRows()).map((row) => row.status),
      ["received_late"],
    );

    // The balance is still owed: a new attempt starts at once and succeeds.
    const retry = await startRemaining(ctx);
    assert.notEqual(retry.transactionId, payment.transactionId);
    const paid = await ctx.sendReturn(signed(returnParams(retry)));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã thanh toán đủ");
  });

  test("R8 failed remaining return changes nothing and allows a retry", async (t) => {
    const { ctx, payment } = await startPayable(t);
    const bookingBefore = await ctx.readBooking();

    const failed = await ctx.sendReturn(
      signed(
        returnParams(payment, {
          vnp_ResponseCode: "24",
          vnp_TransactionStatus: "02",
        }),
      ),
    );
    assert.equal(failed.status, 200);
    assert.equal(failed.body.already_applied, false);
    assert.equal(failed.body.payment.type, "remaining");
    assert.equal(failed.body.payment.status, "failed");
    assert.equal(failed.body.retryable, true);
    assert.equal(failed.body.booking.status, "Đã đặt lịch");
    assert.equal(failed.body.booking.paymentStatus, "Đã cọc 30%");

    const after = await ctx.readBooking();
    assert.equal(after.status, "Đã đặt lịch");
    assert.equal(after.paymentStatus, "Đã cọc 30%");
    assert.deepEqual(after.selectedPhotoIds, [PREVIEW_ID]);
    assert.deepEqual(after.price, bookingBefore.price);
    assert.equal(after.activePayment, undefined);
    assert.deepEqual(
      (await remainingRows()).map((row) => row.status),
      ["failed"],
    );

    // The selection is still open, and a new attempt can start at once and succeed.
    const retry = await startRemaining(ctx);
    assert.notEqual(retry.transactionId, payment.transactionId);
    const paid = await ctx.sendReturn(signed(returnParams(retry)));
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payment.status, "paid");
    assert.equal((await ctx.readBooking()).paymentStatus, "Đã thanh toán đủ");
  });
});
