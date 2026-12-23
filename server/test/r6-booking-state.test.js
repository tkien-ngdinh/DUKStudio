"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

// Set UPLOAD_DIR before loading app modules so env validation uses the temp directory.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-r6-"));
process.env.UPLOAD_DIR = uploadDir;

const clock = require("../src/config/clock");
const pool = require("../src/db/pool");
const { ApiError } = require("../src/middleware/error");
const {
  BOOKING_TRANSITIONS,
  assertBookingTransition,
  loadBookingTransitionState,
} = require("../src/services/booking-state");
const { resetDb, startApp } = require("./helpers");

after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));

function clearUploads() {
  for (const name of fs.readdirSync(uploadDir)) {
    fs.rmSync(path.join(uploadDir, name), { recursive: true, force: true });
  }
}

function pngBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return bytes;
}

function previewForm(filename = "preview.png") {
  const body = new FormData();
  body.set("file", new Blob([pngBytes()], { type: "image/png" }), filename);
  return body;
}

async function loginAll(login) {
  const [thao, linh, customer2, mai, tuan, staff3, superadmin] = await Promise.all([
    login("thao"),
    login("linh"),
    login("customer2"),
    login("mai"),
    login("tuan"),
    login("staff3"),
    login("superadmin"),
  ]);
  return { thao, linh, customer2, mai, tuan, staff3, superadmin };
}

async function createBookingFromThread(
  api,
  adminToken,
  customerToken,
  conversationId,
  proposalBody,
) {
  const propRes = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: "POST",
    body: proposalBody,
  });
  assert.equal(propRes.status, 200);

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId: propRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);

  const createRes = await api(adminToken)("/bookings", {
    method: "POST",
    body: { conversationId },
  });
  assert.equal(createRes.status, 201);
  return createRes.body.booking;
}

async function seedDepositAndJob(
  bookingCode,
  jobId,
  depositAmount = 540000,
  jobStatus = "Hoàn thành",
) {
  const { rows } = await pool.query(
    "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = $1 RETURNING id",
    [bookingCode],
  );
  assert.equal(rows.length, 1);
  const bookingDbId = rows[0].id;

  await pool.query(
    `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
     VALUES ($1, $2, 'deposit', $3, 'paid', $4)`,
    [`tx-dep-${bookingCode}`, bookingDbId, depositAmount, clock.now()],
  );
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
     VALUES ($1, $2, 'u-tuan', 'photographer', $3)`,
    [jobId, bookingDbId, jobStatus],
  );
  return bookingDbId;
}

async function seedRemainingPayment(bookingDbId, bookingCode, remainingAmount = 1260000) {
  await pool.query(
    `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
     VALUES ($1, $2, 'remaining', $3, 'paid', $4)`,
    [`tx-rem-${bookingCode}`, bookingDbId, remainingAmount, clock.now()],
  );
}

async function uploadPreview(api, staffToken, jobId, index = 1) {
  const res = await api(staffToken)(`/staff/jobs/${jobId}/previews`, {
    method: "POST",
    body: previewForm(`preview-${index}.png`),
  });
  assert.equal(res.status, 201);
  return res.body.preview.id;
}

async function setupGs1024ReadyToReceive(api, tokens) {
  await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
    date: "2026-10-24",
    makeup: "13:00 - 14:00",
    shoot: "14:00 - 16:00",
    room: "Phòng B",
  });
  const bookingDbId = await seedDepositAndJob("GS-1024", "job-101");
  const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);

  const selectRes = await api(tokens.linh)("/gallery/GS-1024/select", {
    method: "POST",
    body: { photoIds: [prev1], notes: "Chỉnh sáng tự nhiên" },
  });
  assert.equal(selectRes.status, 200);

  const linkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
    method: "POST",
    body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
  });
  assert.equal(linkRes.status, 200);

  await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);
  return { bookingDbId, prev1 };
}

describe("R6 booking state transitions and order enforcement", () => {
  beforeEach(async () => {
    await resetDb();
    clearUploads();
  });

  test("R6 jump Cho coc 30% to Hoan thanh is refused with 409 and PATCH status override is refused, while valid full path completes with 200", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    const b1 = await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(b1.id, "GS-1024");
    assert.equal(b1.status, "Chờ cọc 30%");

    // Contract runnable refusal: fresh GS-1024 without selection cannot confirm receipt
    const freshReceiveRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(freshReceiveRes.status, 409);
    assert.equal(freshReceiveRes.body.error.code, "CONFLICT");
    assert.equal(
      freshReceiveRes.body.error.message,
      "At least one photo must be selected before confirming photo receipt",
    );

    // Direct status override via PATCH /api/bookings/:id cannot jump to Hoàn thành
    const patchJumpRes = await api(tokens.thao)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Hoàn thành", cancelReason: "Bypass" },
    });
    assert.equal(patchJumpRes.status, 400);
    assert.equal(patchJumpRes.body.error.code, "BAD_REQUEST");

    // Even if selections and final_link exist in DB on an unpaid Chờ cọc 30% booking, jump to Hoàn thành is refused with 409
    const b2 = await createBookingFromThread(api, tokens.thao, tokens.customer2, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(b2.id, "GS-1025");
    const { rows: b2Rows } = await pool.query("SELECT id FROM bookings WHERE code = 'GS-1025'");
    const b2DbId = b2Rows[0].id;
    await pool.query(
      "INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status) VALUES ('job-jump', $1, 'u-tuan', 'photographer', 'Hoàn thành')",
      [b2DbId],
    );
    await pool.query(
      "INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes) VALUES ('prev-jump', 'job-jump', 'prev-jump.png', 'image/png', 64)",
    );
    await pool.query("INSERT INTO photo_selections (booking_id, submitted_at) VALUES ($1, $2)", [
      b2DbId,
      clock.now(),
    ]);
    await pool.query(
      "INSERT INTO selected_photos (booking_id, preview_id) VALUES ($1, 'prev-jump')",
      [b2DbId],
    );
    await pool.query(
      "UPDATE bookings SET final_link = 'https://files.gradstudio.test/final/GS-1025.zip' WHERE id = $1",
      [b2DbId],
    );

    const unpaidJumpRes = await api(tokens.customer2)("/gallery/GS-1025/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(unpaidJumpRes.status, 409);
    assert.equal(unpaidJumpRes.body.error.code, "CONFLICT");

    const b2Detail = await api(tokens.customer2)("/bookings/GS-1025");
    assert.equal(b2Detail.status, 200);
    assert.equal(b2Detail.body.booking.status, "Chờ cọc 30%");

    // Positive control: complete GS-1024 through all required milestones in order
    const bookingDbId = await seedDepositAndJob("GS-1024", "job-101");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);
    const selectRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev1] },
    });
    assert.equal(selectRes.status, 200);

    await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);
    const finalUrl = "https://files.gradstudio.test/final/GS-1024.zip";
    const linkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: finalUrl },
    });
    assert.equal(linkRes.status, 200);

    const receiveRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(receiveRes.status, 200);
    assert.deepEqual(receiveRes.body, {
      success: true,
      booking: {
        id: "GS-1024",
        status: "Hoàn thành",
        hasDeposit: true,
        hasFinalPayment: true,
        completedAt: clock.now().toISOString(),
        finalLink: finalUrl,
      },
    });

    const bookingAfter = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(bookingAfter.status, 200);
    assert.equal(bookingAfter.body.booking.status, "Hoàn thành");
    assert.equal(bookingAfter.body.booking.paymentStatus, "Đã thanh toán đủ");
    assert.equal(bookingAfter.body.booking.photoStatus, "Đã nhận ảnh");

    const convAfter = await api(tokens.linh)("/conversations/c-linh-06");
    assert.equal(convAfter.status, 200);
    assert.equal(convAfter.body.conversation.status, "Hoàn thành");
  });

  test("R6 receive without final link is refused with 409 and succeeds with 200 once final link is attached", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const bookingDbId = await seedDepositAndJob("GS-1024", "job-101");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);

    assert.equal(
      (
        await api(tokens.linh)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      200,
    );
    await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);

    // Missing final link -> 409 CONFLICT
    const missingLinkRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(missingLinkRes.status, 409);
    assert.equal(missingLinkRes.body.error.code, "CONFLICT");
    assert.match(missingLinkRes.body.error.message, /link/iu);

    const stillBooked = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(stillBooked.body.booking.status, "Đã đặt lịch");

    // Positive control: Admin attaches final link, then customer confirms receipt -> 200 OK
    const finalUrl = "https://files.gradstudio.test/final/GS-1024.zip";
    const linkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: finalUrl },
    });
    assert.equal(linkRes.status, 200);
    assert.equal(linkRes.body.booking.photoStatus, "Đã có link ảnh cuối");

    const receiveOkRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(receiveOkRes.status, 200);
    assert.equal(receiveOkRes.body.booking.status, "Hoàn thành");
    assert.equal(receiveOkRes.body.booking.finalLink, finalUrl);
  });

  test("R6 receive without 70% payment is refused with 409 even when final link is attached, then succeeds after 70% payment", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const bookingDbId = await seedDepositAndJob("GS-1024", "job-101");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);

    assert.equal(
      (
        await api(tokens.linh)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1024/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
        })
      ).status,
      200,
    );

    // 70% balance still unpaid -> 409 CONFLICT
    const unpaidRemRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(unpaidRemRes.status, 409);
    assert.equal(unpaidRemRes.body.error.code, "CONFLICT");
    assert.match(unpaidRemRes.body.error.message, /70%/u);

    const detailBefore = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailBefore.body.booking.status, "Đã đặt lịch");
    assert.equal(detailBefore.body.booking.paymentStatus, "Đã cọc 30%");
    assert.equal(detailBefore.body.booking.photoStatus, "Đã có link ảnh cuối");

    // Positive control: settle 70% remaining balance, then confirm receipt -> 200 OK
    await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);
    const receiveOkRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(receiveOkRes.status, 200);
    assert.equal(receiveOkRes.body.booking.status, "Hoàn thành");
    assert.equal(receiveOkRes.body.booking.hasFinalPayment, true);
  });

  test("R6 receive enforces auth, ownership, strict empty body, 404, cancelled or completed guards, and concurrency", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    await setupGs1024ReadyToReceive(api, tokens);

    // Create a cancelled second booking to verify Đã hủy -> 409 on receive
    await createBookingFromThread(api, tokens.thao, tokens.customer2, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025", {
          method: "PATCH",
          body: { status: "Đã hủy", cancelReason: "Cancelled before completion" },
        })
      ).status,
      200,
    );

    const unauthRes = await api()("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    const otherCustRes = await api(tokens.customer2)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(otherCustRes.status, 403);
    assert.equal(otherCustRes.body.error.code, "FORBIDDEN");
    assert.equal(
      otherCustRes.body.error.message,
      "Access denied. Only the customer who owns this booking can confirm receipt",
    );

    for (const token of [tokens.thao, tokens.tuan, tokens.mai, tokens.staff3, tokens.superadmin]) {
      const roleDeniedRes = await api(token)("/gallery/GS-1024/receive", {
        method: "POST",
        body: {},
      });
      assert.equal(roleDeniedRes.status, 403);
      assert.equal(roleDeniedRes.body.error.code, "FORBIDDEN");
    }

    for (const badId of ["GS-9999", "GS-1024%00", encodeURIComponent("' OR '1'='1")]) {
      const notFoundRes = await api(tokens.linh)(`/gallery/${badId}/receive`, {
        method: "POST",
        body: {},
      });
      assert.equal(notFoundRes.status, 404);
      assert.equal(notFoundRes.body.error.code, "NOT_FOUND");
    }

    // Undocumented body flags, __proto__, array, and malformed JSON are refused with 400
    const flagRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: { bypassPayment: true },
    });
    assert.equal(flagRes.status, 400);
    assert.equal(flagRes.body.error.code, "BAD_REQUEST");
    assert.ok(flagRes.body.error.fields.bypassPayment);

    const protoRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"__proto__":{"admin":true}}',
    });
    assert.equal(protoRes.status, 400);
    assert.equal(protoRes.body.error.code, "BAD_REQUEST");

    const arrayRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: [],
    });
    assert.equal(arrayRes.status, 400);
    assert.equal(arrayRes.body.error.code, "BAD_REQUEST");

    const brokenJsonRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    assert.equal(brokenJsonRes.status, 400);
    assert.equal(brokenJsonRes.body.error.code, "BAD_REQUEST");

    // Cancelled booking cannot transition to Hoàn thành
    const cancelledReceiveRes = await api(tokens.customer2)("/gallery/GS-1025/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(cancelledReceiveRes.status, 409);
    assert.equal(cancelledReceiveRes.body.error.code, "CONFLICT");

    // Concurrent receive calls allow exactly one 200 and one 409
    const [r1, r2] = await Promise.all([
      api(tokens.linh)("/gallery/GS-1024/receive", { method: "POST", body: {} }),
      api(tokens.linh)("/gallery/GS-1024/receive", { method: "POST", body: {} }),
    ]);
    assert.deepEqual(
      [r1.status, r2.status].sort((a, b) => a - b),
      [200, 409],
    );

    // Subsequent receive on completed booking is refused with 409
    const repeatRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(repeatRes.status, 409);
    assert.equal(repeatRes.body.error.code, "CONFLICT");
  });

  test("R6 selection, final-link, reschedule, and cancel obey the single state table (409 on illegal jumps, 200 on valid steps)", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    // 1) GS-1024 in Chờ cọc 30%: final-link and photo selection are refused with 409
    await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const earlyLinkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(earlyLinkRes.status, 409);

    const earlySelectRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: ["prev-01"] },
    });
    assert.equal(earlySelectRes.status, 409);
    assert.equal(earlySelectRes.body.error.code, "CONFLICT");

    // 2) Confirm deposit, complete shoot, upload previews -> selection succeeds (200)
    const bookingDbId = await seedDepositAndJob("GS-1024", "job-101");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);
    const prev2 = await uploadPreview(api, tokens.tuan, "job-101", 2);

    // Final-link before photo selection is refused (409)
    const linkBeforeSelectRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(linkBeforeSelectRes.status, 409);

    // Selection succeeds (200) before 70% payment
    const selectOkRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev1] },
    });
    assert.equal(selectOkRes.status, 200);

    // 3) Settle 70% remaining balance -> selection is locked (409)
    await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);
    const lockedSelectRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev2] },
    });
    assert.equal(lockedSelectRes.status, 409);
    assert.equal(lockedSelectRes.body.error.code, "CONFLICT");
    assert.equal(
      lockedSelectRes.body.error.message,
      "Photo selection is locked after the remaining balance has been paid",
    );

    // 4) Attach final link -> 200, then duplicate final link -> 409
    const linkOkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(linkOkRes.status, 200);

    const dupLinkRes = await api(tokens.thao)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024-v2.zip" },
    });
    assert.equal(dupLinkRes.status, 409);

    // 5) Complete GS-1024 -> mutations (reschedule, cancel, select, final-link) are refused with 409
    assert.equal(
      (await api(tokens.linh)("/gallery/GS-1024/receive", { method: "POST", body: {} })).status,
      200,
    );

    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1024", {
          method: "PATCH",
          body: { date: "2026-10-28", time: "14:00" },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1024", {
          method: "PATCH",
          body: { status: "Đã hủy", cancelReason: "Cannot cancel completed booking" },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.linh)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev2] },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1024/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1024-v3.zip" },
        })
      ).status,
      409,
    );

    // 6) Active booking GS-1025 allows reschedule (200) and cancel (200), then Đã hủy refuses further mutations (409)
    await createBookingFromThread(api, tokens.thao, tokens.customer2, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025", {
          method: "PATCH",
          body: { date: "2026-10-27", time: "10:00" },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025", {
          method: "PATCH",
          body: { status: "Đã hủy", cancelReason: "Customer cancelled" },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025", {
          method: "PATCH",
          body: { date: "2026-10-29", time: "10:00" },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025", {
          method: "PATCH",
          body: { status: "Đã hủy", cancelReason: "Cancel twice" },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.customer2)("/gallery/GS-1025/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(tokens.thao)("/bookings/GS-1025/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1025.zip" },
        })
      ).status,
      409,
    );
  });

  test("R6 single transition table in services/booking-state.js enforces 70% payment gate and all lifecycle transitions", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    const expectedActions = [
      "initiate_deposit",
      "confirm_deposit",
      "q2_recover_deposit",
      "select_photos",
      "initiate_remaining",
      "confirm_remaining",
      "attach_final_link",
      "receive_photos",
      "reschedule",
      "cancel",
    ];
    for (const action of expectedActions) {
      assert.ok(BOOKING_TRANSITIONS[action], `BOOKING_TRANSITIONS must define '${action}'`);
    }

    await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });

    const { rows: bookingRows } = await pool.query(
      "SELECT id FROM bookings WHERE code = 'GS-1024'",
    );
    const bookingDbId = bookingRows[0].id;

    // 1) Chờ cọc 30%: deposit actions succeed, 70% remaining actions throw 409
    let state = await loadBookingTransitionState(pool, bookingDbId);
    assert.equal(assertBookingTransition(state, "initiate_deposit").nextStatus, "Chờ cọc 30%");
    assert.equal(assertBookingTransition(state, "confirm_deposit").nextStatus, "Đã đặt lịch");

    for (const action of ["initiate_remaining", "confirm_remaining"]) {
      assert.throws(
        () => assertBookingTransition(state, action),
        (err) =>
          err instanceof ApiError &&
          err.status === 409 &&
          err.message === "The 30% deposit must be paid before the remaining balance",
      );
    }

    // 2) Deposit paid (Đã đặt lịch), photographer job Chưa bắt đầu -> 70% remaining throws 409
    await seedDepositAndJob("GS-1024", "job-101", 540000, "Chưa bắt đầu");
    state = await loadBookingTransitionState(pool, bookingDbId);
    for (const action of ["initiate_remaining", "confirm_remaining"]) {
      assert.throws(
        () => assertBookingTransition(state, action),
        (err) => err instanceof ApiError && err.status === 409,
      );
    }

    // 3) Photographer job Đang làm -> 70% remaining still throws 409
    await pool.query("UPDATE staff_jobs SET status = 'Đang làm' WHERE id = 'job-101'");
    state = await loadBookingTransitionState(pool, bookingDbId);
    assert.throws(
      () => assertBookingTransition(state, "initiate_remaining"),
      (err) => err instanceof ApiError && err.status === 409,
    );

    // 4) Photographer job Hoàn thành + preview uploaded, NO photo selection -> 70% throws 409
    await pool.query("UPDATE staff_jobs SET status = 'Hoàn thành' WHERE id = 'job-101'");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);
    state = await loadBookingTransitionState(pool, bookingDbId);
    for (const action of ["initiate_remaining", "confirm_remaining"]) {
      assert.throws(
        () => assertBookingTransition(state, action),
        (err) => err instanceof ApiError && err.status === 409,
      );
    }

    // 5) Customer selects photo via real HTTP -> 70% remaining actions succeed; deposit actions throw 409
    const selectRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev1] },
    });
    assert.equal(selectRes.status, 200);

    state = await loadBookingTransitionState(pool, bookingDbId);
    assert.equal(assertBookingTransition(state, "initiate_remaining").nextStatus, "Đã đặt lịch");
    assert.equal(assertBookingTransition(state, "confirm_remaining").nextStatus, "Đã đặt lịch");

    for (const depositAction of ["initiate_deposit", "confirm_deposit", "q2_recover_deposit"]) {
      assert.throws(
        () => assertBookingTransition(state, depositAction),
        (err) => err instanceof ApiError && err.status === 409,
      );
    }

    // 6) Already paid 70% -> subsequent initiate_remaining & confirm_remaining throw 409
    await seedRemainingPayment(bookingDbId, "GS-1024", 1260000);
    state = await loadBookingTransitionState(pool, bookingDbId);
    for (const action of ["initiate_remaining", "confirm_remaining"]) {
      assert.throws(
        () => assertBookingTransition(state, action),
        (err) => err instanceof ApiError && err.status === 409,
      );
    }
  });
});
