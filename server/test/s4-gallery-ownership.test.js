"use strict";

const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");
const jwt = require("jsonwebtoken");

// Set UPLOAD_DIR before loading app modules so env validation uses the temp directory.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-s4-gallery-"));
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

function previewForm(bytes = pngBytes(), filename = "preview-01.png") {
  const body = new FormData();
  body.set("file", new Blob([bytes], { type: "image/png" }), filename);
  return body;
}

function invalidTokens() {
  return [
    undefined,
    "not-a-jwt",
    jwt.sign({ role: "customer" }, null, { algorithm: "none", expiresIn: "8h", subject: "u-linh" }),
    jwt.sign({ role: "customer" }, randomBytes(32), {
      algorithm: "HS256",
      expiresIn: "8h",
      subject: "u-linh",
    }),
  ];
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

async function createGs1024WithDepositAndJobs(api, tokens) {
  const propRes = await api(tokens.thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    },
  });
  assert.equal(propRes.status, 200);

  const acceptRes = await api(tokens.linh)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: propRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);

  const createRes = await api(tokens.thao)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.booking.id, "GS-1024");

  const { rows } = await pool.query(
    "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
  );
  const bookingDbId = rows[0].id;

  await pool.query(
    `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
     VALUES ('tx-dep-s4g', $1, 'deposit', 540000, 'paid', $2)`,
    [bookingDbId, clock.now()],
  );
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status) VALUES
       ('job-101', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu'),
       ('job-102', $1, 'u-mai', 'makeup', 'Chưa bắt đầu')`,
    [bookingDbId],
  );
  return bookingDbId;
}

describe("S4 gallery and preview ownership (STT 17 parallel allocation)", () => {
  beforeEach(async () => {
    await resetDb();
    clearUploads();
  });

  test("S4 POST /api/gallery/:id/select enforces 401 on missing or invalid token, 403 pre-read ownership on customer2 and studio roles, and 200 for owner", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);
    const bookingDbId = await createGs1024WithDepositAndJobs(api, tokens);

    assert.equal(
      (
        await api(tokens.tuan)("/staff/jobs/job-101", {
          method: "PATCH",
          body: { status: "Hoàn thành" },
        })
      ).status,
      200,
    );
    const uploadRes = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: previewForm(),
    });
    assert.equal(uploadRes.status, 201);
    const previewId = uploadRes.body.preview.id;

    // Missing or invalid tokens get 401
    for (const token of invalidTokens()) {
      const res = await api(token)("/gallery/GS-1024/select", {
        method: "POST",
        body: { photoIds: [previewId] },
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, "UNAUTHORIZED");
    }

    // Non-owner customer2 gets 403 even with empty, missing, or over-limit payloads (no limit/state leak)
    const thirtyOneIds = Array.from(
      { length: 31 },
      (_, i) => `prev-${String(i + 1).padStart(2, "0")}`,
    );
    for (const probeBody of [
      { photoIds: [previewId] },
      { photoIds: [] },
      { notes: "probe" },
      { photoIds: thirtyOneIds },
    ]) {
      const otherCustomerRes = await api(tokens.customer2)("/gallery/GS-1024/select", {
        method: "POST",
        body: probeBody,
      });
      assert.equal(otherCustomerRes.status, 403);
      assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");
      assert.equal(
        otherCustomerRes.body.error.message,
        "Access denied. Only the booking owner can select photos",
      );
    }

    // Studio roles cannot select customer photos
    for (const token of [tokens.thao, tokens.tuan, tokens.mai, tokens.staff3, tokens.superadmin]) {
      const roleDeniedRes = await api(token)("/gallery/GS-1024/select", {
        method: "POST",
        body: { photoIds: [previewId] },
      });
      assert.equal(roleDeniedRes.status, 403);
      assert.equal(roleDeniedRes.body.error.code, "FORBIDDEN");
    }

    const { rows: selectionCount } = await pool.query(
      "SELECT COUNT(*)::int AS count FROM photo_selections WHERE booking_id = $1",
      [bookingDbId],
    );
    const { rows: photoCount } = await pool.query(
      "SELECT COUNT(*)::int AS count FROM selected_photos WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(selectionCount[0].count, 0);
    assert.equal(photoCount[0].count, 0);

    // Positive control: booking owner Linh selects the preview
    const okRes = await api(tokens.linh)("/gallery/GS-1024/select", {
      method: "POST",
      body: { photoIds: [previewId] },
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.body.selectedPhotos, [previewId]);

    const detailRes = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(detailRes.status, 200);
    assert.deepEqual(detailRes.body.booking.selectedPhotoIds, [previewId]);
  });

  test("S4 POST /api/gallery/:id/receive enforces 401 on missing or invalid token, 403 pre-read ownership on customer2 and studio roles, and 200 for owner", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);
    const bookingDbId = await createGs1024WithDepositAndJobs(api, tokens);

    assert.equal(
      (
        await api(tokens.tuan)("/staff/jobs/job-101", {
          method: "PATCH",
          body: { status: "Hoàn thành" },
        })
      ).status,
      200,
    );
    const uploadRes = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: previewForm(),
    });
    assert.equal(uploadRes.status, 201);

    assert.equal(
      (
        await api(tokens.linh)("/gallery/GS-1024/select", {
          method: "POST",
          body: { photoIds: [uploadRes.body.preview.id] },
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
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-rem-s4g', $1, 'remaining', 1260000, 'paid', $2)`,
      [bookingDbId, clock.now()],
    );

    // Missing or invalid tokens get 401
    for (const token of invalidTokens()) {
      const res = await api(token)("/gallery/GS-1024/receive", {
        method: "POST",
        body: {},
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, "UNAUTHORIZED");
    }

    // Non-owner customer2 gets 403 before payload validation or completion state leaks
    for (const probeBody of [{}, { bypassPayment: true }]) {
      const otherCustomerRes = await api(tokens.customer2)("/gallery/GS-1024/receive", {
        method: "POST",
        body: probeBody,
      });
      assert.equal(otherCustomerRes.status, 403);
      assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");
      assert.equal(
        otherCustomerRes.body.error.message,
        "Access denied. Only the customer who owns this booking can confirm receipt",
      );
    }

    // Studio roles cannot confirm customer photo receipt
    for (const token of [tokens.thao, tokens.tuan, tokens.mai, tokens.staff3, tokens.superadmin]) {
      const roleDeniedRes = await api(token)("/gallery/GS-1024/receive", {
        method: "POST",
        body: {},
      });
      assert.equal(roleDeniedRes.status, 403);
      assert.equal(roleDeniedRes.body.error.code, "FORBIDDEN");
    }

    const { rows: beforeRows } = await pool.query(
      "SELECT status, completed_at FROM bookings WHERE id = $1",
      [bookingDbId],
    );
    assert.equal(beforeRows[0].status, "Đã đặt lịch");
    assert.equal(beforeRows[0].completed_at, null);

    // Positive control: booking owner Linh confirms receipt
    const okRes = await api(tokens.linh)("/gallery/GS-1024/receive", {
      method: "POST",
      body: {},
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.booking.status, "Hoàn thành");

    const convRes = await api(tokens.linh)("/conversations/c-linh-06");
    assert.equal(convRes.status, 200);
    assert.equal(convRes.body.conversation.status, "Hoàn thành");
  });

  test("S4 POST /api/staff/jobs/:id/previews enforces 401 and assigned-staff 403 ownership with 201 positive control", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);
    await createGs1024WithDepositAndJobs(api, tokens);

    // Missing or invalid tokens get 401
    for (const token of invalidTokens()) {
      const res = await api(token)("/staff/jobs/job-101/previews", {
        method: "POST",
        body: previewForm(),
      });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, "UNAUTHORIZED");
    }

    // Unassigned staff3, makeup artist mai (wrong job), customers, admin, and superadmin get 403
    for (const token of [
      tokens.staff3,
      tokens.mai,
      tokens.linh,
      tokens.customer2,
      tokens.thao,
      tokens.superadmin,
    ]) {
      const deniedRes = await api(token)("/staff/jobs/job-101/previews", {
        method: "POST",
        body: previewForm(),
      });
      assert.equal(deniedRes.status, 403);
      assert.equal(deniedRes.body.error.code, "FORBIDDEN");
    }

    assert.deepEqual(fs.readdirSync(uploadDir), []);
    const { rows: previewCount } = await pool.query("SELECT COUNT(*)::int AS count FROM previews");
    assert.equal(previewCount[0].count, 0);

    // Positive control: assigned photographer Tuan uploads preview
    const okRes = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: previewForm(),
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.preview.id, "prev-01");
  });

  test("S4 GET /api/previews/:id enforces 401 and owner, assigned-staff, or admin 403 boundary with 200 positive controls", async (t) => {
    const { api, login } = await startApp(t);
    const tokens = await loginAll(login);
    await createGs1024WithDepositAndJobs(api, tokens);

    const bytes = pngBytes(128);
    const uploadRes = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: previewForm(bytes, "preview-s4.png"),
    });
    assert.equal(uploadRes.status, 201);
    assert.equal(uploadRes.body.preview.url, `/api/previews/${uploadRes.body.preview.id}`);
    const previewPath = `/previews/${uploadRes.body.preview.id}`;

    // Missing or invalid tokens get 401
    for (const token of invalidTokens()) {
      const res = await api(token)(previewPath);
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, "UNAUTHORIZED");
    }

    // Other customer, unassigned staff3, and superadmin get 403
    for (const token of [tokens.customer2, tokens.staff3, tokens.superadmin]) {
      const deniedRes = await api(token)(previewPath);
      assert.equal(deniedRes.status, 403);
      assert.equal(deniedRes.body.error.code, "FORBIDDEN");
    }

    // Positive controls: owner Linh, assigned photographer Tuan, and admin Thao can download
    for (const token of [tokens.linh, tokens.tuan, tokens.thao]) {
      const okRes = await api(token)(previewPath);
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get("content-type"), "image/png");
      assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
      assert.deepEqual(okRes.body, bytes);
    }
  });
});
