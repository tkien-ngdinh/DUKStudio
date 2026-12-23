"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-r5r6-rev-"));
process.env.UPLOAD_DIR = uploadDir;

const clock = require("../src/config/clock");
const pool = require("../src/db/pool");
const { ApiError } = require("../src/middleware/error");
const { assertBookingTransition } = require("../src/services/booking-state");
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

async function setupBookedWithPreview(api, login) {
  const [thaoToken, linhToken, tuanToken] = await Promise.all([
    login("thao"),
    login("linh"),
    login("tuan"),
  ]);

  const propRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: { date: "2026-10-24", makeup: "13:00 - 14:00", shoot: "14:00 - 16:00", room: "Phòng B" },
  });
  assert.equal(propRes.status, 200);

  const acceptRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: propRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);

  const createRes = await api(thaoToken)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(createRes.status, 201);

  const { rows } = await pool.query(
    "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
  );
  const bookingDbId = rows[0].id;
  await pool.query(
    `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
     VALUES ('tx-dep-rev', $1, 'deposit', 540000, 'paid', $2)`,
    [bookingDbId, clock.now()],
  );
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
     VALUES ('job-rev-1', $1, 'u-tuan', 'photographer', 'Hoàn thành')`,
    [bookingDbId],
  );

  const uploadRes = await api(tuanToken)("/staff/jobs/job-rev-1/previews", {
    method: "POST",
    body: previewForm("rev-1.png"),
  });
  assert.equal(uploadRes.status, 201);

  const uploadRes2 = await api(tuanToken)("/staff/jobs/job-rev-1/previews", {
    method: "POST",
    body: previewForm("rev-2.png"),
  });
  assert.equal(uploadRes2.status, 201);

  return {
    thaoToken,
    linhToken,
    bookingDbId,
    prev1: uploadRes.body.preview.id,
    prev2: uploadRes2.body.preview.id,
  };
}

describe("R5 & R6 review edge cases and hardening", () => {
  beforeEach(async () => {
    await resetDb();
    clearUploads();
  });

  test("R6 POST /api/gallery/:id/receive rejects non-empty non-JSON bodies with 400 while allowing truly bodyless POST", async (t) => {
    const { api, login } = await startApp(t);
    const { thaoToken, linhToken, bookingDbId, prev1 } = await setupBookedWithPreview(api, login);

    assert.equal(
      (
        await api(linhToken)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(thaoToken)("/bookings/GS-1024/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
        })
      ).status,
      200,
    );
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-rem-rev', $1, 'remaining', 1260000, 'paid', $2)`,
      [bookingDbId, clock.now()],
    );

    // Non-empty text/plain body must be refused 400, not silently ignored as {}
    const textBodyRes = await api(linhToken)("/gallery/GS-1024/receive", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: '{"bypassPayment":true}',
    });
    assert.equal(textBodyRes.status, 400);
    assert.equal(textBodyRes.body.error.code, "BAD_REQUEST");

    // Booking must still be Đã đặt lịch until a valid empty/JSON receive succeeds
    const midDetail = await api(linhToken)("/bookings/GS-1024");
    assert.equal(midDetail.body.booking.status, "Đã đặt lịch");

    // Positive control: truly bodyless POST succeeds with 200
    const emptyPostRes = await api(linhToken)("/gallery/GS-1024/receive", {
      method: "POST",
    });
    assert.equal(emptyPostRes.status, 200);
    assert.equal(emptyPostRes.body.booking.status, "Hoàn thành");
  });

  test("R6 booking routes reject NUL bytes in :id with 404 instead of 500", async (t) => {
    const { api, login } = await startApp(t);
    const { thaoToken, linhToken, prev1 } = await setupBookedWithPreview(api, login);

    assert.equal(
      (
        await api(linhToken)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      200,
    );

    const getNulRes = await api(thaoToken)("/bookings/GS-1024%00");
    assert.equal(getNulRes.status, 404);
    assert.equal(getNulRes.body.error.code, "NOT_FOUND");

    const patchNulRes = await api(thaoToken)("/bookings/GS-1024%00", {
      method: "PATCH",
      body: { date: "2026-10-28", time: "14:00" },
    });
    assert.equal(patchNulRes.status, 404);
    assert.equal(patchNulRes.body.error.code, "NOT_FOUND");

    const finalLinkNulRes = await api(thaoToken)("/bookings/GS-1024%00/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(finalLinkNulRes.status, 404);
    assert.equal(finalLinkNulRes.body.error.code, "NOT_FOUND");

    // Positive control on clean ID
    const okLinkRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(okLinkRes.status, 200);
  });

  test("R6 assertBookingTransition handles missing booking state with 404 and valid state succeeds", () => {
    assert.throws(
      () => assertBookingTransition(null, "receive_photos"),
      (err) => err instanceof ApiError && err.status === 404,
    );

    const ready = {
      status: "Đã đặt lịch",
      finalLink: "https://files.gradstudio.test/final/GS-1024.zip",
      completedAt: null,
      hasPaidDeposit: true,
      hasPaidRemaining: true,
      hasUnappliedDeposit: false,
      selectedCount: 1,
      photographerJobStatus: "Hoàn thành",
    };
    assert.equal(assertBookingTransition(ready, "receive_photos").nextStatus, "Hoàn thành");
  });

  test("R5 & R6 reject empty photo_selections row without selected_photos and serialize concurrent mutations cleanly", async (t) => {
    const { api, login } = await startApp(t);
    const { thaoToken, linhToken, bookingDbId, prev1, prev2 } = await setupBookedWithPreview(
      api,
      login,
    );

    // An orphan photo_selections row with zero selected_photos rows must NOT count as selected
    await pool.query("INSERT INTO photo_selections (booking_id, submitted_at) VALUES ($1, $2)", [
      bookingDbId,
      clock.now(),
    ]);
    const detailOrphan = await api(linhToken)("/bookings/GS-1024");
    assert.equal(detailOrphan.status, 200);
    assert.equal(detailOrphan.body.booking.photoStatus, "Chờ chọn ảnh");
    assert.equal(
      (
        await api(thaoToken)("/bookings/GS-1024/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
        })
      ).status,
      409,
    );

    // Valid selection saves cleanly and updates photoStatus
    assert.equal(
      (
        await api(linhToken)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [prev1] },
        })
      ).status,
      200,
    );

    // Concurrent select + final-link: either final-link succeeds after select, or final-link blocks select with 409
    const [selRace, linkRace] = await Promise.all([
      api(linhToken)("/gallery/GS-1024/select", {
        method: "POST",
        body: { photoIds: [prev2] },
      }),
      api(thaoToken)("/bookings/GS-1024/final-link", {
        method: "POST",
        body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
      }),
    ]);
    assert.equal(linkRace.status, 200);
    assert.ok(selRace.status === 200 || selRace.status === 409);

    // Prepare 70% payment and test concurrent cancel vs receive
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-rem-race', $1, 'remaining', 1260000, 'paid', $2)`,
      [bookingDbId, clock.now()],
    );
    const [cancelRace, receiveRace] = await Promise.all([
      api(thaoToken)("/bookings/GS-1024", {
        method: "PATCH",
        body: { status: "Đã hủy", cancelReason: "Race check" },
      }),
      api(linhToken)("/gallery/GS-1024/receive", {
        method: "POST",
        body: {},
      }),
    ]);
    assert.deepEqual(
      [cancelRace.status, receiveRace.status].sort((a, b) => a - b),
      [200, 409],
    );
  });
});
