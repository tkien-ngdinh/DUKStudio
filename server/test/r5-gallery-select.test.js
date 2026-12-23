"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

// Set UPLOAD_DIR before loading app modules so env validation uses the temp directory.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-r5-"));
process.env.UPLOAD_DIR = uploadDir;

const clock = require("../src/config/clock");
const pool = require("../src/db/pool");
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
  const proposalId = propRes.body.proposal.id;

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId },
  });
  assert.equal(acceptRes.status, 200);

  const createRes = await api(adminToken)("/bookings", {
    method: "POST",
    body: { conversationId },
  });
  assert.equal(createRes.status, 201);
  return createRes.body.booking;
}

async function seedPaidDepositAndPhotographerJob(bookingCode, jobId, depositAmount = 540000) {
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
     VALUES ($1, $2, 'u-tuan', 'photographer', 'Hoàn thành')`,
    [jobId, bookingDbId],
  );
  return bookingDbId;
}

async function uploadPreview(api, staffToken, jobId, index = 1) {
  const res = await api(staffToken)(`/staff/jobs/${jobId}/previews`, {
    method: "POST",
    body: previewForm(`preview-${index}.png`),
  });
  assert.equal(res.status, 201);
  return res.body.preview.id;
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

describe("R5 gallery photo selection (POST /api/gallery/:id/select)", () => {
  beforeEach(async () => {
    await resetDb();
    clearUploads();
  });

  test("R5 only booking owner selects photos; unauthenticated gets 401 and non-owners get 403", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    const booking = await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(booking.id, "GS-1024");
    const bookingDbId = await seedPaidDepositAndPhotographerJob("GS-1024", "job-101");
    const previewId = await uploadPreview(api, tokens.tuan, "job-101", 1);

    // Unauthenticated request gets 401
    const unauthRes = await api()("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [previewId] },
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    // Other customer gets 403 even on malformed selection counts (no leak of package limits or state)
    for (const badBody of [{ photoIds: [previewId] }, { photoIds: [] }, { notes: "probe" }]) {
      const otherCustomerRes = await api(tokens.customer2)("/gallery/GS-1024/select", {
        method: "POST",
        body: badBody,
      });
      assert.equal(otherCustomerRes.status, 403);
      assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");
      assert.equal(
        otherCustomerRes.body.error.message,
        "Access denied. Only the booking owner can select photos",
      );
    }

    // Studio roles (admin, assigned staff, unassigned staff, superadmin) cannot select customer photos
    for (const token of [tokens.thao, tokens.mai, tokens.tuan, tokens.staff3, tokens.superadmin]) {
      const roleDeniedRes = await api(token)("/gallery/GS-1024/select", {
        method: "POST",
        body: { photoIds: [previewId] },
      });
      assert.equal(roleDeniedRes.status, 403);
      assert.equal(roleDeniedRes.body.error.code, "FORBIDDEN");
    }

    const { rows: beforeSelect } = await pool.query(
      "SELECT booking_id FROM photo_selections WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(beforeSelect.length, 0);

    // Positive control: booking owner Linh selects the preview
    const okRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: {
        photoIds: [previewId],
        notes: "Chỉnh sáng da tự nhiên và làm mờ hậu cảnh",
      },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.bookingId, "GS-1024");
    assert.equal(okRes.body.selectedCount, 1);
    assert.deepEqual(okRes.body.selectedPhotos, [previewId]);
    assert.equal(okRes.body.status, "Đã chọn ảnh");
    assert.ok(Number.isFinite(Date.parse(okRes.body.submittedAt)));

    const detailRes = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.booking.photoStatus, "Đã chọn ảnh");
    assert.deepEqual(detailRes.body.booking.selectedPhotoIds, [previewId]);
    assert.equal(detailRes.body.booking.status, "Đã đặt lịch");
  });

  test("R5 accepts only previews belonging to the same booking and rejects foreign or unknown preview IDs", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    const b1 = await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const b2 = await createBookingFromThread(api, tokens.thao, tokens.customer2, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(b1.id, "GS-1024");
    assert.equal(b2.id, "GS-1025");

    await seedPaidDepositAndPhotographerJob("GS-1024", "job-101", 540000);
    await seedPaidDepositAndPhotographerJob("GS-1025", "job-201", 207000);

    // Create a second booking owned by Linh herself so we verify per-booking scoping, not just per-customer
    const linhSecondConv = await api(tokens.linh)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-co-ban",
        preferredDate: "2026-10-26",
        preferredTime: "10:00",
        message: "Em muốn đặt thêm một buổi chụp tốt nghiệp cơ bản.",
      },
    });
    assert.equal(linhSecondConv.status, 201);
    const b3 = await createBookingFromThread(
      api,
      tokens.thao,
      tokens.linh,
      linhSecondConv.body.conversation.id,
      {
        date: "2026-10-26",
        makeup: "",
        shoot: "10:00 - 11:00",
        room: "Phòng A",
      },
    );
    assert.equal(b3.id, "GS-1026");
    await seedPaidDepositAndPhotographerJob("GS-1026", "job-301", 360000);

    const gs1024Prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);
    const gs1024Prev2 = await uploadPreview(api, tokens.tuan, "job-101", 2);
    const gs1025ForeignPrev = await uploadPreview(api, tokens.tuan, "job-201", 3);
    const gs1026OwnOtherPrev = await uploadPreview(api, tokens.tuan, "job-301", 4);

    // Selecting a preview uploaded to customer2's GS-1025 is refused
    const foreignOnlyRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [gs1025ForeignPrev] },
    });
    assert.equal(foreignOnlyRes.status, 400);
    assert.equal(foreignOnlyRes.body.error.code, "BAD_REQUEST");
    assert.ok(foreignOnlyRes.body.error.fields.photoIds);

    // Selecting a preview from Linh's own other booking (GS-1026) is also refused on GS-1024
    const ownOtherBookingRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [gs1026OwnOtherPrev] },
    });
    assert.equal(ownOtherBookingRes.status, 400);
    assert.equal(ownOtherBookingRes.body.error.code, "BAD_REQUEST");
    assert.ok(ownOtherBookingRes.body.error.fields.photoIds);

    // Mixing a valid own preview with a foreign preview is refused atomically
    const mixedRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [gs1024Prev1, gs1025ForeignPrev] },
    });
    assert.equal(mixedRes.status, 400);
    assert.equal(mixedRes.body.error.code, "BAD_REQUEST");
    assert.ok(mixedRes.body.error.fields.photoIds);

    // Unknown preview ID is refused
    const unknownPrevRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: ["prev-does-not-exist"] },
    });
    assert.equal(unknownPrevRes.status, 400);
    assert.equal(unknownPrevRes.body.error.code, "BAD_REQUEST");
    assert.ok(unknownPrevRes.body.error.fields.photoIds);

    // Verify GS-1024 remains unselected after refused requests
    const detailBefore = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailBefore.status, 200);
    assert.equal(detailBefore.body.booking.photoStatus, "Chờ chọn ảnh");
    assert.deepEqual(detailBefore.body.booking.selectedPhotoIds, []);

    // Positive control: Linh selects only GS-1024 previews
    const okRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [gs1024Prev1, gs1024Prev2] },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.selectedCount, 2);
    assert.deepEqual(okRes.body.selectedPhotos, [gs1024Prev1, gs1024Prev2]);

    const detailAfter = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailAfter.status, 200);
    assert.equal(detailAfter.body.booking.photoStatus, "Đã chọn ảnh");
    assert.deepEqual(detailAfter.body.booking.selectedPhotoIds, [gs1024Prev1, gs1024Prev2]);
  });

  test("R5 enforces maximum 30 photos on Premium package and package maxSelect 10 on Portrait package", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    const b1 = await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(b1.id, "GS-1024");
    assert.equal(b1.maxSelect, 30);

    // Contract check: 31 photos on fresh GS-1024 (before previews/deposit) fails 400 with exact cap error
    const thirtyOneFakeIds = Array.from(
      { length: 31 },
      (_, i) => `prev-${String(i + 1).padStart(2, "0")}`,
    );
    const over30EarlyRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: thirtyOneFakeIds },
    });
    assert.equal(over30EarlyRes.status, 400);
    assert.equal(over30EarlyRes.body.error.code, "BAD_REQUEST");
    assert.equal(over30EarlyRes.body.error.message, "Invalid selection payload");
    assert.equal(
      over30EarlyRes.body.error.fields.photoIds,
      "Maximum 30 photos can be selected for retouching",
    );

    // Upload 31 real previews for GS-1024 (maxSelect = 30)
    await seedPaidDepositAndPhotographerJob("GS-1024", "job-101", 540000);
    const gs1024Previews = [];
    for (let i = 1; i <= 31; i += 1) {
      gs1024Previews.push(await uploadPreview(api, tokens.tuan, "job-101", i));
    }

    const over30Res = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: gs1024Previews },
    });
    assert.equal(over30Res.status, 400);
    assert.equal(
      over30Res.body.error.fields.photoIds,
      "Maximum 30 photos can be selected for retouching",
    );

    // Selecting exactly 30 valid previews succeeds
    const exact30 = gs1024Previews.slice(0, 30);
    const ok30Res = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: exact30 },
    });
    assert.equal(ok30Res.status, 200);
    assert.equal(ok30Res.body.selectedCount, 30);
    assert.equal(ok30Res.body.selectedPhotos.length, 30);

    // Second booking uses pkg-chan-dung (max_select = 10): 11 is refused, 10 succeeds
    const b2 = await createBookingFromThread(api, tokens.thao, tokens.customer2, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(b2.id, "GS-1025");
    assert.equal(b2.maxSelect, 10);

    await seedPaidDepositAndPhotographerJob("GS-1025", "job-201", 207000);
    const gs1025Previews = [];
    for (let i = 1; i <= 11; i += 1) {
      gs1025Previews.push(await uploadPreview(api, tokens.tuan, "job-201", 100 + i));
    }

    const over10Res = await api(tokens.customer2)("/gallery/GS-1025/select", {
      method: "POST",
      body: { photoIds: gs1025Previews },
    });
    assert.equal(over10Res.status, 400);
    assert.equal(
      over10Res.body.error.fields.photoIds,
      "Maximum 10 photos can be selected for retouching",
    );

    const exact10Res = await api(tokens.customer2)("/gallery/GS-1025/select", {
      method: "POST",
      body: { photoIds: gs1025Previews.slice(0, 10) },
    });
    assert.equal(exact10Res.status, 200);
    assert.equal(exact10Res.body.selectedCount, 10);
  });

  test("R5 validates payload fields, duplicates, unknown keys, missing or NUL booking IDs, and allows replacing selection", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);

    await createBookingFromThread(api, tokens.thao, tokens.linh, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });

    // Contract runnable 400 validation examples (also work before previews/deposit)
    const missingFieldRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { notes: "Chỉnh da" },
    });
    assert.equal(missingFieldRes.status, 400);
    assert.equal(missingFieldRes.body.error.code, "BAD_REQUEST");
    assert.equal(missingFieldRes.body.error.message, "Invalid selection payload");
    assert.equal(
      missingFieldRes.body.error.fields.photoIds,
      "photoIds is required and must be an array",
    );

    const emptyRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [] },
    });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, "BAD_REQUEST");
    assert.equal(emptyRes.body.error.message, "Invalid selection payload");
    assert.equal(emptyRes.body.error.fields.photoIds, "At least 1 photo must be selected");

    // Paid deposit + two real previews for remaining checks and positive replacement control
    const bookingDbId = await seedPaidDepositAndPhotographerJob("GS-1024", "job-101");
    const prev1 = await uploadPreview(api, tokens.tuan, "job-101", 1);
    const prev2 = await uploadPreview(api, tokens.tuan, "job-101", 2);

    const badPayloads = [
      { photoIds: prev1 },
      { photoIds: [prev1, prev1] },
      { photoIds: [123] },
      { photoIds: ["   "] },
      { photoIds: [prev1], notes: 123 },
      { photoIds: [prev1], extraField: true },
    ];
    for (const body of badPayloads) {
      const badRes = await api(tokens.linh)("/gallery/GS-1024/select", {
        method: "POST",
        body,
      });
      assert.equal(badRes.status, 400);
      assert.equal(badRes.body.error.code, "BAD_REQUEST");
      assert.ok(badRes.body.error.fields && Object.keys(badRes.body.error.fields).length > 0);
    }

    // Reject __proto__ key in raw JSON and malformed JSON cleanly with 400
    const protoRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: `{"photoIds":["${prev1}"],"__proto__":{"admin":true}}`,
    });
    assert.equal(protoRes.status, 400);
    assert.equal(protoRes.body.error.code, "BAD_REQUEST");

    const malformedRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"photoIds":',
    });
    assert.equal(malformedRes.status, 400);
    assert.equal(malformedRes.body.error.code, "BAD_REQUEST");

    // SQL injection in photoIds does not error 500; rejected as invalid preview ID (400)
    const sqliPhotoRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: ["' OR '1'='1"] },
    });
    assert.equal(sqliPhotoRes.status, 400);
    assert.equal(sqliPhotoRes.body.error.code, "BAD_REQUEST");

    // Missing, NUL-byte, and SQLi booking IDs return 404 without hitting 500
    for (const badId of ["GS-9999", "GS-1024%00", encodeURIComponent("' OR '1'='1")]) {
      const notFoundRes = await api(tokens.linh)(`/gallery/${badId}/select`, {
        method: "POST",
        body: { photoIds: [prev1] },
      });
      assert.equal(notFoundRes.status, 404);
      assert.equal(notFoundRes.body.error.code, "NOT_FOUND");
    }

    // Positive control: select prev1, then replace selection with prev2 before 70% payment
    const firstSelect = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev1], notes: "First draft" },
    });
    assert.equal(firstSelect.status, 200);
    assert.deepEqual(firstSelect.body.selectedPhotos, [prev1]);

    const replaceSelect = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [prev2], notes: "Updated notes" },
    });
    assert.equal(replaceSelect.status, 200);
    assert.equal(replaceSelect.body.selectedCount, 1);
    assert.deepEqual(replaceSelect.body.selectedPhotos, [prev2]);
    assert.equal(replaceSelect.body.status, "Đã chọn ảnh");
    assert.equal(replaceSelect.body.submittedAt, clock.now().toISOString());

    const detailRes = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailRes.status, 200);
    assert.deepEqual(detailRes.body.booking.selectedPhotoIds, [prev2]);
    assert.equal(detailRes.body.booking.status, "Đã đặt lịch");

    const { rows: noteRows } = await pool.query(
      "SELECT notes, submitted_at FROM photo_selections WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(noteRows.length, 1);
    assert.equal(noteRows[0].notes, "Updated notes");
    assert.equal(noteRows[0].submitted_at.toISOString(), clock.now().toISOString());
  });
});
