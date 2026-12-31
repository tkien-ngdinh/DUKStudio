"use strict";

// Set deterministic clock, sandbox VNPay, and isolated upload dir before loading app modules.
process.env.APP_NOW = "2026-10-23T14:00";
process.env.VNP_TMN_CODE = "TESTTMN1";
process.env.VNP_HASH_SECRET = "test-only-hash-secret";
process.env.VNP_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
process.env.VNP_RETURN_URL = "http://localhost:4173/thanh-toan/ket-qua";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-groupb-"));
process.env.UPLOAD_DIR = uploadDir;

const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));

function signVnpay(params, secret = process.env.VNP_HASH_SECRET) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto.createHmac("sha512", secret).update(payload, "utf8").digest("hex");
}

function buildSignedReturn(payment, transactionNo = "14000001") {
  const checkout = Object.fromEntries(new URL(payment.redirectUrl).searchParams);
  const params = {
    vnp_Amount: checkout.vnp_Amount,
    vnp_BankCode: "NCB",
    vnp_OrderInfo: checkout.vnp_OrderInfo,
    vnp_PayDate: checkout.vnp_CreateDate,
    vnp_ResponseCode: "00",
    vnp_TmnCode: checkout.vnp_TmnCode,
    vnp_TransactionNo: transactionNo,
    vnp_TransactionStatus: "00",
    vnp_TxnRef: checkout.vnp_TxnRef,
  };
  return { ...params, vnp_SecureHash: signVnpay(params) };
}

function pngForm(bytesSize = 64, filename = "preview-01.png") {
  const bytes = Buffer.alloc(bytesSize, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  const body = new FormData();
  body.set("file", new Blob([bytes], { type: "image/png" }), filename);
  return body;
}

function storedFiles() {
  return fs.readdirSync(uploadDir);
}

async function setupPaidDeposit(api, thao, linh) {
  const proposeRes = await api(thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    },
  });
  assert.equal(proposeRes.status, 200);

  const acceptRes = await api(linh)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: proposeRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);

  const bookingRes = await api(thao)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(bookingRes.status, 201);
  const bookingId = bookingRes.body.booking.id;

  const depositRes = await api(linh)("/payments/deposit", {
    method: "POST",
    body: { bookingId, paymentMethod: "vnpay" },
  });
  assert.equal(depositRes.status, 200);

  const returnRes = await api(linh)("/payments/vnpay/return", {
    method: "POST",
    body: buildSignedReturn(depositRes.body.payment, "14000011"),
  });
  assert.equal(returnRes.status, 200);
  return bookingId;
}

describe("PA#6 Group B staff job and preview upload guards (E1, #9, E2)", () => {
  beforeEach(async () => {
    for (const file of storedFiles()) {
      fs.rmSync(path.join(uploadDir, file), { force: true });
    }
    await resetDb();
  });

  test("E1: makeup staff cannot upload preview photos to a makeup job", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, mai] = await Promise.all([login("thao"), login("linh"), login("mai")]);
    const bookingId = await setupPaidDeposit(api, thao, linh);
    const makeupJobId = `job-${bookingId}-makeup`;

    const res = await api(mai)(`/staff/jobs/${makeupJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "makeup.png"),
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "CONFLICT");
    assert.equal(
      res.body.error.message,
      "Preview photos can only be uploaded for photography jobs",
    );

    const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM previews");
    assert.equal(rows[0].count, 0);
    assert.deepEqual(storedFiles(), []);
  });

  test("E2: cancelled booking blocks preview uploads", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, tuan] = await Promise.all([login("thao"), login("linh"), login("tuan")]);
    const bookingId = await setupPaidDeposit(api, thao, linh);
    const photoJobId = `job-${bookingId}-photographer`;

    const cancelRes = await api(thao)(`/bookings/${bookingId}`, {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Khách đổi kế hoạch" },
    });
    assert.equal(cancelRes.status, 200);

    const res = await api(tuan)(`/staff/jobs/${photoJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "cancelled.png"),
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "CONFLICT");
    assert.equal(res.body.error.message, "Cannot upload previews for a cancelled booking");
    assert.deepEqual(storedFiles(), []);
  });

  test("#9: paid remaining 70% balance blocks reverting job status and uploading previews", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, tuan] = await Promise.all([login("thao"), login("linh"), login("tuan")]);
    const bookingId = await setupPaidDeposit(api, thao, linh);
    const photoJobId = `job-${bookingId}-photographer`;

    const firstUpload = await api(tuan)(`/staff/jobs/${photoJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "first.png"),
    });
    assert.equal(firstUpload.status, 201);
    const previewId = firstUpload.body.preview.id;
    const filesBeforeLock = storedFiles().length;

    const selectRes = await api(linh)(`/gallery/${bookingId}/select`, {
      method: "POST",
      body: { photoIds: [previewId] },
    });
    assert.equal(selectRes.status, 200);

    const completeJobRes = await api(tuan)(`/staff/jobs/${photoJobId}`, {
      method: "PATCH",
      body: { status: "Hoàn thành" },
    });
    assert.equal(completeJobRes.status, 200);

    const remRes = await api(linh)("/payments/remaining", {
      method: "POST",
      body: { bookingId, paymentMethod: "vnpay" },
    });
    assert.equal(remRes.status, 200);

    const remReturn = await api(linh)("/payments/vnpay/return", {
      method: "POST",
      body: buildSignedReturn(remRes.body.payment, "14000012"),
    });
    assert.equal(remReturn.status, 200);

    const revertRes = await api(tuan)(`/staff/jobs/${photoJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(revertRes.status, 409);
    assert.equal(revertRes.body.error.code, "CONFLICT");
    assert.equal(
      revertRes.body.error.message,
      "Cannot revert a job after the remaining 70% balance has been paid",
    );

    const lateUpload = await api(tuan)(`/staff/jobs/${photoJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "late.png"),
    });
    assert.equal(lateUpload.status, 409);
    assert.equal(lateUpload.body.error.code, "CONFLICT");
    assert.equal(
      lateUpload.body.error.message,
      "Cannot upload previews after the remaining 70% balance has been paid",
    );

    assert.equal(storedFiles().length, filesBeforeLock);
  });

  test("E2: completed booking keeps job readable but blocks PATCH and preview upload", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, tuan] = await Promise.all([login("thao"), login("linh"), login("tuan")]);
    const bookingId = await setupPaidDeposit(api, thao, linh);
    const photoJobId = `job-${bookingId}-photographer`;

    const firstUpload = await api(tuan)(`/staff/jobs/${photoJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "first.png"),
    });
    assert.equal(firstUpload.status, 201);
    const filesBeforeComplete = storedFiles().length;

    const selectRes = await api(linh)(`/gallery/${bookingId}/select`, {
      method: "POST",
      body: { photoIds: [firstUpload.body.preview.id] },
    });
    assert.equal(selectRes.status, 200);

    assert.equal(
      (
        await api(tuan)(`/staff/jobs/${photoJobId}`, {
          method: "PATCH",
          body: { status: "Hoàn thành" },
        })
      ).status,
      200,
    );

    const remRes = await api(linh)("/payments/remaining", {
      method: "POST",
      body: { bookingId, paymentMethod: "vnpay" },
    });
    assert.equal(
      (
        await api(linh)("/payments/vnpay/return", {
          method: "POST",
          body: buildSignedReturn(remRes.body.payment, "14000013"),
        })
      ).status,
      200,
    );

    assert.equal(
      (
        await api(thao)(`/bookings/${bookingId}/final-link`, {
          method: "POST",
          body: { url: "https://drive.google.com/drive/folders/final-e2" },
        })
      ).status,
      200,
    );

    const receiveRes = await api(linh)(`/gallery/${bookingId}/receive`, {
      method: "POST",
      body: {},
    });
    assert.equal(receiveRes.status, 200);
    assert.equal(receiveRes.body.booking.status, "Hoàn thành");

    const listRes = await api(tuan)("/staff/jobs");
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.jobs.some((j) => j.id === photoJobId));

    const patchRes = await api(tuan)(`/staff/jobs/${photoJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(patchRes.status, 409);
    assert.equal(patchRes.body.error.code, "CONFLICT");
    assert.equal(patchRes.body.error.message, "Cannot update a job for a completed booking");

    const uploadRes = await api(tuan)(`/staff/jobs/${photoJobId}/previews`, {
      method: "POST",
      body: pngForm(64, "after-complete.png"),
    });
    assert.equal(uploadRes.status, 409);
    assert.equal(uploadRes.body.error.code, "CONFLICT");
    assert.equal(uploadRes.body.error.message, "Cannot upload previews for a completed booking");
    assert.equal(storedFiles().length, filesBeforeComplete);
  });
});
