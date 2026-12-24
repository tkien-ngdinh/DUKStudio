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

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-g8-"));
process.env.UPLOAD_DIR = uploadDir;

const clock = require("../src/config/clock");
const pool = require("../src/db/pool");
const {
  assertBookingTransition,
  loadBookingTransitionState,
} = require("../src/services/booking-state");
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

async function createAndPayDeposit(
  api,
  adminToken,
  customerToken,
  conversationId,
  proposalBody,
  txnNo,
) {
  const proposeRes = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: "POST",
    body: proposalBody,
  });
  assert.equal(proposeRes.status, 200, `propose-time failed for ${conversationId}`);

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId: proposeRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200, `respond-proposal failed for ${conversationId}`);

  const bookingRes = await api(adminToken)("/bookings", {
    method: "POST",
    body: { conversationId },
  });
  assert.equal(bookingRes.status, 201, `create booking failed for ${conversationId}`);
  const bookingId = bookingRes.body.booking.id;

  const depositRes = await api(customerToken)("/payments/deposit", {
    method: "POST",
    body: { bookingId, paymentMethod: "vnpay" },
  });
  assert.equal(depositRes.status, 200, `initiate deposit failed for ${bookingId}`);

  const returnRes = await api(customerToken)("/payments/vnpay/return", {
    method: "POST",
    body: buildSignedReturn(depositRes.body.payment, txnNo),
  });
  assert.equal(returnRes.status, 200, `vnpay return failed for ${bookingId}`);
  assert.equal(returnRes.body.booking.status, "Đã đặt lịch");

  return bookingId;
}

describe("G8 Staff Jobs (GET /api/staff/jobs, PATCH /api/staff/jobs/:id)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("G8 end-to-end job creation via deposit confirmation, chronological listing, and contract fields", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, customer2, tuan, mai, staff3] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("tuan"),
      login("mai"),
      login("staff3"),
    ]);

    // Fresh seed has no jobs
    const initialTuan = await api(tuan)("/staff/jobs");
    assert.equal(initialTuan.status, 200);
    assert.deepEqual(initialTuan.body, { jobs: [] });

    const initialMai = await api(mai)("/staff/jobs");
    assert.equal(initialMai.status, 200);
    assert.deepEqual(initialMai.body, { jobs: [] });

    // Create off-site yearbook booking for customer2 on 2026-10-25 first (later date)
    const convRes = await api(customer2)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-ky-yeu",
        preferredDate: "2026-10-25",
        participantCount: 10,
        message: "Chụp kỷ yếu lớp tại trường",
      },
    });
    assert.equal(convRes.status, 201);
    const yearbookConvId = convRes.body.conversation.id;

    const gsYearbook = await createAndPayDeposit(
      api,
      thao,
      customer2,
      yearbookConvId,
      {
        date: "2026-10-25",
        makeup: null,
        shoot: "09:00 - 12:00",
        room: null,
        photographerId: "u-tuan",
      },
      "14000001",
    );

    // Create Linh's graduation booking with makeup on 2026-10-24 (earlier date)
    const gsGrad = await createAndPayDeposit(
      api,
      thao,
      linh,
      "c-linh-06",
      {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
      "14000002",
    );

    // Tuan sees both photographer jobs sorted chronologically (2026-10-24 before 2026-10-25)
    const tuanJobs = await api(tuan)("/staff/jobs");
    assert.equal(tuanJobs.status, 200);
    assert.deepEqual(tuanJobs.body.jobs, [
      {
        id: `job-${gsGrad}-photographer`,
        bookingId: gsGrad,
        role: "photographer",
        service: "Gói Tốt nghiệp Premium",
        customerName: "Linh",
        date: "2026-10-24",
        time: "14:00 - 16:00",
        location: "Phòng B",
        status: "Chưa bắt đầu",
        previewsCount: 0,
      },
      {
        id: `job-${gsYearbook}-photographer`,
        bookingId: gsYearbook,
        role: "photographer",
        service: "Gói Kỷ yếu Lớp",
        customerName: "Customer 2",
        date: "2026-10-25",
        time: "09:00 - 12:00",
        location: "Tại chỗ",
        status: "Chưa bắt đầu",
        previewsCount: 0,
      },
    ]);

    // Mai sees her makeup job with makeup time and fixed makeup location
    const maiJobs = await api(mai)("/staff/jobs");
    assert.equal(maiJobs.status, 200);
    assert.deepEqual(maiJobs.body.jobs, [
      {
        id: `job-${gsGrad}-makeup`,
        bookingId: gsGrad,
        role: "makeup",
        service: "Gói Tốt nghiệp Premium",
        customerName: "Linh",
        date: "2026-10-24",
        time: "13:00 - 14:00",
        location: "Khu trang điểm, tầng 1",
        status: "Chưa bắt đầu",
        previewsCount: 0,
      },
    ]);

    // Unassigned staff3 sees no jobs
    const staff3Jobs = await api(staff3)("/staff/jobs");
    assert.equal(staff3Jobs.status, 200);
    assert.deepEqual(staff3Jobs.body, { jobs: [] });
  });

  test("G8 integrates with preview upload count, R7 reschedule/cancel, and R6 70% payment unlock", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, customer2, tuan, mai] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("tuan"),
      login("mai"),
    ]);

    const gsGrad = await createAndPayDeposit(
      api,
      thao,
      linh,
      "c-linh-06",
      {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
      "14000011",
    );

    const convRes = await api(customer2)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-ky-yeu",
        preferredDate: "2026-10-25",
        participantCount: 10,
        message: "Đặt lịch kỷ yếu",
      },
    });
    assert.equal(convRes.status, 201);

    const gsYearbook = await createAndPayDeposit(
      api,
      thao,
      customer2,
      convRes.body.conversation.id,
      {
        date: "2026-10-25",
        makeup: null,
        shoot: "09:00 - 12:00",
        room: null,
        photographerId: "u-tuan",
      },
      "14000012",
    );

    const tuanGradJobId = `job-${gsGrad}-photographer`;
    const tuanYearbookJobId = `job-${gsYearbook}-photographer`;

    // Upload preview increments previewsCount
    const uploadRes = await api(tuan)(`/staff/jobs/${tuanGradJobId}/previews`, {
      method: "POST",
      body: pngForm(128, "grad-01.png"),
    });
    assert.equal(uploadRes.status, 201);
    const previewId = uploadRes.body.preview.id;

    const afterUpload = await api(tuan)("/staff/jobs");
    assert.equal(afterUpload.status, 200);
    const uploadedJob = afterUpload.body.jobs.find((j) => j.id === tuanGradJobId);
    assert.equal(uploadedJob.previewsCount, 1);

    // R7 reschedule updates date/time reflected in GET /api/staff/jobs
    const rescheduleRes = await api(thao)(`/bookings/${gsGrad}`, {
      method: "PATCH",
      body: { date: "2026-10-26", time: "10:00" },
    });
    assert.equal(rescheduleRes.status, 200);

    const tuanAfterReschedule = await api(tuan)("/staff/jobs");
    const maiAfterReschedule = await api(mai)("/staff/jobs");
    const tuanRescheduledJob = tuanAfterReschedule.body.jobs.find((j) => j.id === tuanGradJobId);
    const maiRescheduledJob = maiAfterReschedule.body.jobs[0];
    assert.equal(tuanRescheduledJob.date, "2026-10-26");
    assert.equal(tuanRescheduledJob.time, "10:00 - 12:00");
    assert.equal(tuanRescheduledJob.location, "Phòng B");
    assert.equal(maiRescheduledJob.date, "2026-10-26");
    assert.equal(maiRescheduledJob.time, "09:00 - 10:00");

    // R7 cancel excludes job from GET /api/staff/jobs and returns 409 on PATCH
    const cancelRes = await api(thao)(`/bookings/${gsYearbook}`, {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Khách hủy lịch" },
    });
    assert.equal(cancelRes.status, 200);

    const tuanAfterCancel = await api(tuan)("/staff/jobs");
    assert.deepEqual(
      tuanAfterCancel.body.jobs.map((j) => j.id),
      [tuanGradJobId],
    );

    const patchCancelledJob = await api(tuan)(`/staff/jobs/${tuanYearbookJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(patchCancelledJob.status, 409);
    assert.equal(patchCancelledJob.body.error.code, "CONFLICT");

    // PATCH job status uses clock.js, does not mutate booking status, and gates R6 70% payment
    const startRes = await api(tuan)(`/staff/jobs/${tuanGradJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(startRes.status, 200);
    assert.deepEqual(startRes.body.job, {
      id: tuanGradJobId,
      bookingId: gsGrad,
      status: "Đang làm",
      updatedAt: clock.now().toISOString(),
    });

    // Customer selects photo while job is still Đang làm -> R6 70% remaining gate blocks (409)
    const selectRes = await api(linh)(`/gallery/${gsGrad}/select`, {
      method: "POST",
      body: { photoIds: [previewId], notes: "Chỉnh nhẹ ánh sáng" },
    });
    assert.equal(selectRes.status, 200);

    const {
      rows: [bookingRow],
    } = await pool.query("SELECT id FROM bookings WHERE code = $1", [gsGrad]);
    const blockedState = await loadBookingTransitionState(pool, bookingRow.id);
    assert.equal(blockedState.photographerJobStatus, "Đang làm");
    assert.throws(
      () => assertBookingTransition(blockedState, "initiate_remaining"),
      (err) => err && err.status === 409,
    );

    // Complete photographer job -> booking status stays Đã đặt lịch, R6 70% gate unlocks
    const finishRes = await api(tuan)(`/staff/jobs/${tuanGradJobId}`, {
      method: "PATCH",
      body: { status: "Hoàn thành" },
    });
    assert.equal(finishRes.status, 200);
    assert.deepEqual(finishRes.body.job, {
      id: tuanGradJobId,
      bookingId: gsGrad,
      status: "Hoàn thành",
      updatedAt: clock.now().toISOString(),
    });

    const bookingCheck = await api(linh)(`/bookings/${gsGrad}`);
    assert.equal(bookingCheck.status, 200);
    assert.equal(bookingCheck.body.booking.status, "Đã đặt lịch");

    const unlockedState = await loadBookingTransitionState(pool, bookingRow.id);
    assert.equal(unlockedState.photographerJobStatus, "Hoàn thành");
    assert.equal(
      assertBookingTransition(unlockedState, "initiate_remaining").nextStatus,
      "Đã đặt lịch",
    );
    assert.equal(
      assertBookingTransition(unlockedState, "confirm_remaining").nextStatus,
      "Đã đặt lịch",
    );
  });

  test("G8 enforces S1/S4 auth, ownership, and One Error Shape validation", async (t) => {
    const { api, login } = await startApp(t);
    const [thao, linh, customer2, tuan, mai, staff3, superadmin] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("tuan"),
      login("mai"),
      login("staff3"),
      login("superadmin"),
    ]);

    const gsGrad = await createAndPayDeposit(
      api,
      thao,
      linh,
      "c-linh-06",
      {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
      "14000021",
    );
    const tuanJobId = `job-${gsGrad}-photographer`;
    const maiJobId = `job-${gsGrad}-makeup`;

    // 401 without token or invalid token
    for (const [method, url, body] of [
      ["GET", "/staff/jobs", undefined],
      ["PATCH", `/staff/jobs/${tuanJobId}`, { status: "Đang làm" }],
    ]) {
      const noToken = await api()(url, { method, body });
      assert.equal(noToken.status, 401);
      assert.equal(noToken.body.error.code, "UNAUTHORIZED");

      const badToken = await api("not-a-jwt")(url, { method, body });
      assert.equal(badToken.status, 401);
      assert.equal(badToken.body.error.code, "UNAUTHORIZED");
    }

    // 403 for non-staff roles
    for (const token of [linh, customer2, thao, superadmin]) {
      const getDenied = await api(token)("/staff/jobs");
      assert.equal(getDenied.status, 403);
      assert.equal(getDenied.body.error.code, "FORBIDDEN");

      const patchDenied = await api(token)(`/staff/jobs/${tuanJobId}`, {
        method: "PATCH",
        body: { status: "Đang làm" },
      });
      assert.equal(patchDenied.status, 403);
      assert.equal(patchDenied.body.error.code, "FORBIDDEN");
    }

    // 403 for other staff (staff3, mai on tuan's job, tuan on mai's job)
    for (const [token, targetJobId] of [
      [staff3, tuanJobId],
      [mai, tuanJobId],
      [tuan, maiJobId],
    ]) {
      const crossStaff = await api(token)(`/staff/jobs/${targetJobId}`, {
        method: "PATCH",
        body: { status: "Đang làm" },
      });
      assert.equal(crossStaff.status, 403);
      assert.equal(crossStaff.body.error.code, "FORBIDDEN");
    }

    // 404 for unknown :id and NUL-byte :id
    for (const missingId of ["job-999", `${tuanJobId}%00`]) {
      const notFound = await api(tuan)(`/staff/jobs/${missingId}`, {
        method: "PATCH",
        body: { status: "Hoàn thành" },
      });
      assert.equal(notFound.status, 404);
      assert.equal(notFound.body.error.code, "NOT_FOUND");
    }

    // 400 with error.fields for invalid status, missing status, non-object, malformed JSON, unknown fields, __proto__
    const invalidStatus = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      body: { status: "invalid_status" },
    });
    assert.equal(invalidStatus.status, 400);
    assert.equal(invalidStatus.body.error.code, "BAD_REQUEST");
    assert.equal(typeof invalidStatus.body.error.fields.status, "string");

    const missingStatus = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      body: {},
    });
    assert.equal(missingStatus.status, 400);
    assert.equal(missingStatus.body.error.code, "BAD_REQUEST");
    assert.equal(typeof missingStatus.body.error.fields.status, "string");

    const arrayBody = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      body: [],
    });
    assert.equal(arrayBody.status, 400);
    assert.equal(arrayBody.body.error.code, "BAD_REQUEST");
    assert.ok(arrayBody.body.error.fields);

    const malformedJson = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json",
    });
    assert.equal(malformedJson.status, 400);
    assert.equal(malformedJson.body.error.code, "BAD_REQUEST");

    const unknownField = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm", extra: "nope" },
    });
    assert.equal(unknownField.status, 400);
    assert.equal(unknownField.body.error.code, "BAD_REQUEST");
    assert.equal(typeof unknownField.body.error.fields.extra, "string");

    const protoField = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: '{"status":"Đang làm","__proto__":"pollute"}',
    });
    assert.equal(protoField.status, 400);
    assert.equal(protoField.body.error.code, "BAD_REQUEST");
    assert.ok(protoField.body.error.fields);
    assert.equal({}.polluted, undefined);

    const nullBody = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "null",
    });
    assert.equal(nullBody.status, 400);
    assert.equal(nullBody.body.error.code, "BAD_REQUEST");
    assert.ok(nullBody.body.error.fields);

    const textPlainBody = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "text/plain" },
      body: '{"status":"Đang làm"}',
    });
    assert.equal(textPlainBody.status, 400);
    assert.equal(textPlainBody.body.error.code, "BAD_REQUEST");

    // S1 SQL-injection probes must never leak rows or cause 500
    for (const injection of ["' OR '1'='1", "'; DROP TABLE users; --"]) {
      const encoded = encodeURIComponent(injection);
      const getSqli = await api(tuan)(`/staff/jobs?status=${encoded}`);
      assert.equal(getSqli.status, 200);
      assert.deepEqual(
        getSqli.body.jobs.map((j) => j.id),
        [tuanJobId],
      );

      const patchSqli = await api(tuan)(`/staff/jobs/${encoded}`, {
        method: "PATCH",
        body: { status: "Đang làm" },
      });
      assert.equal(patchSqli.status, 404);
      assert.equal(patchSqli.body.error.code, "NOT_FOUND");
    }

    // Positive control still succeeds after S1 probes
    const okAfterProbes = await api(tuan)(`/staff/jobs/${tuanJobId}`, {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(okAfterProbes.status, 200);
    assert.equal(okAfterProbes.body.job.status, "Đang làm");
  });
});
