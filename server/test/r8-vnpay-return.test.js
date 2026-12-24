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

function sign(params, secret = process.env.VNP_HASH_SECRET) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto.createHmac("sha512", secret).update(payload, "utf8").digest("hex");
}

// Unsigned callback parameters for this checkout, paid at the instant it was created.
function returnParams(payment) {
  const checkout = Object.fromEntries(new URL(payment.redirectUrl).searchParams);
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
  };
}

function signed(params) {
  return { ...params, vnp_SecureHash: sign(params) };
}

// Creates GS-1024 and starts its deposit checkout.
async function setup(t) {
  const { api, login } = await startApp(t);
  const [thao, linh] = await Promise.all([login("thao"), login("linh")]);

  const proposed = await api(thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    },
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

  const deposit = await api(linh)("/payments/deposit", {
    method: "POST",
    body: { bookingId: "GS-1024", paymentMethod: "vnpay" },
  });
  assert.equal(deposit.status, 200, "POST /api/payments/deposit for GS-1024");

  const send = (body) => api(linh)("/payments/vnpay/return", { method: "POST", body });
  const tokens = { thao, linh };
  const read = async (name) => {
    const response = await api(tokens[name])("/bookings/GS-1024");
    assert.equal(response.status, 200);
    return response.body.booking;
  };
  const startAgain = async () =>
    (
      await api(linh)("/payments/deposit", {
        method: "POST",
        body: { bookingId: "GS-1024", paymentMethod: "vnpay" },
      })
    ).body.payment;
  return { send, payment: deposit.body.payment, read, deposit: startAgain };
}

async function state() {
  const bookings = await pool.query("SELECT status FROM bookings WHERE code = 'GS-1024'");
  const payments = await pool.query("SELECT status, processed_at FROM payments");
  const jobs = await pool.query("SELECT id FROM staff_jobs");
  const reminders = await pool.query("SELECT id FROM reminders");
  return {
    booking: bookings.rows[0].status,
    payments: payments.rows,
    jobs: jobs.rows.length,
    reminders: reminders.rows.length,
  };
}

const UNTOUCHED = {
  booking: "Chờ cọc 30%",
  payments: [{ status: "pending", processed_at: null }],
  jobs: 0,
  reminders: 0,
};

function assertRefused(response, field) {
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "BAD_REQUEST");
  assert.ok(response.body.error.fields?.[field], `expected fields.${field}`);
}

async function assertAccepted(send, payment) {
  const response = await send(signed(returnParams(payment)));
  assert.equal(response.status, 200);
  assert.equal(response.body.already_applied, false);
  assert.equal(response.body.payment.status, "paid");
  assert.equal((await state()).booking, "Đã đặt lịch");
}

describe("R8 VNPay return (POST /api/payments/vnpay/return)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R8 tampered amount is refused", async (t) => {
    const { send, payment } = await setup(t);
    const params = returnParams(payment);

    // Validly signed, but not the booking's deposit.
    assertRefused(await send(signed({ ...params, vnp_Amount: "100000" })), "vnp_Amount");
    assert.deepEqual(await state(), UNTOUCHED);

    // Changed after signing.
    assertRefused(await send({ ...signed(params), vnp_Amount: "100000" }), "vnp_SecureHash");
    assert.deepEqual(await state(), UNTOUCHED);

    await assertAccepted(send, payment);
  });

  test("R8 missing signature is refused", async (t) => {
    const { send, payment } = await setup(t);
    const params = returnParams(payment);

    assertRefused(await send(params), "vnp_SecureHash");
    assertRefused(await send({ ...params, vnp_SecureHash: "" }), "vnp_SecureHash");
    assertRefused(
      await send({ ...params, vnp_SecureHash: sign(params, "some-other-secret") }),
      "vnp_SecureHash",
    );
    assert.deepEqual(await state(), UNTOUCHED);

    await assertAccepted(send, payment);
  });

  test("R8 same result twice is applied once", async (t) => {
    const { send, payment } = await setup(t);
    const callback = signed(returnParams(payment));

    // Two tabs deliver the result together, then the page is reloaded.
    const together = await Promise.all([send(callback), send(callback)]);
    assert.deepEqual(
      together.map((response) => response.status),
      [200, 200],
    );
    assert.deepEqual(together.map((response) => response.body.already_applied).sort(), [
      false,
      true,
    ]);
    const applied = await state();

    const replay = await send(callback);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.already_applied, true);
    assert.equal(replay.body.payment.status, "paid");
    assert.equal(replay.body.booking.status, "Đã đặt lịch");
    assert.equal(replay.body.booking.paymentStatus, "Đã cọc 30%");

    assert.equal(applied.booking, "Đã đặt lịch");
    assert.deepEqual(
      applied.payments.map((row) => row.status),
      ["paid"],
    );
    assert.equal(applied.jobs, 2);
    assert.equal(applied.reminders, 1);
    assert.deepEqual(await state(), applied);
  });

  test("R8 late payment is recorded as received_late and shown to Admin only", async (t) => {
    const { send, payment, read } = await setup(t);
    const params = returnParams(payment);
    await pool.query("UPDATE payments SET expires_at = now() - interval '1 hour'");

    const late = await send(signed(params));
    assert.equal(late.status, 200);
    assert.equal(late.body.payment.status, "received_late");
    assert.equal((await state()).booking, "Chờ cọc 30%");
    assert.equal((await state()).jobs, 0);

    const admin = await read("thao");
    assert.equal(admin.latePayments.length, 1);
    assert.equal(admin.latePayments[0].transactionId, payment.transactionId);
    assert.equal(admin.latePayments[0].amount, 540000);
    assert.equal((await read("linh")).latePayments, undefined);
  });

  test("R8 late payment without a provider time does not break the Admin view", async (t) => {
    const { read } = await setup(t);
    await pool.query("UPDATE payments SET status = 'received_late', provider_paid_at = NULL");

    const admin = await read("thao");
    assert.equal(admin.latePayments[0].receivedAt, null);
  });

  test("R8 result without a pay date waits for reconciliation, then applies once", async (t) => {
    const { send, payment, read } = await setup(t);
    const params = returnParams(payment);
    const undated = { ...params };
    delete undated.vnp_PayDate;

    const pending = await send(signed(undated));
    assert.equal(pending.status, 200);
    assert.equal(pending.body.payment.status, "reconciliation_pending");
    assert.equal(pending.body.retryable, false);
    assert.equal((await send(signed(undated))).body.already_applied, true);
    assert.equal((await read("linh")).activePayment, undefined);
    assert.equal((await state()).jobs, 0);

    const resolved = await send(signed(params));
    assert.equal(resolved.body.already_applied, false);
    assert.equal(resolved.body.payment.status, "paid");
    assert.equal((await state()).jobs, 2);
  });

  test("R8 second timely capture is recorded as captured_extra", async (t) => {
    const { send, payment, deposit } = await setup(t);
    await pool.query("UPDATE payments SET status = 'expired'");
    const second = await deposit();

    const first = await send(signed(returnParams(payment)));
    assert.equal(first.body.payment.status, "paid");
    const extra = await send(signed(returnParams(second)));
    assert.equal(extra.status, 200);
    assert.equal(extra.body.payment.status, "captured_extra");
    assert.equal((await state()).jobs, 2);
    assert.equal((await state()).reminders, 1);
  });
});
