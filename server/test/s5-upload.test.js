"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

// UPLOAD_DIR must be set before the app modules read the environment.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-s5-"));
process.env.UPLOAD_DIR = uploadDir;

const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));

const MAX_BYTES = 5242880;

function pngBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return bytes;
}

function jpegBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(bytes);
  return bytes;
}

function webpBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  bytes.write("RIFF", 0, "ascii");
  bytes.writeUInt32LE(size - 8, 4);
  bytes.write("WEBP", 8, "ascii");
  return bytes;
}

function form(bytes, filename, type) {
  const body = new FormData();
  body.set("file", new Blob([bytes], { type }), filename);
  return body;
}

function storedFiles() {
  return fs.readdirSync(uploadDir);
}

async function createGs1024(api, thaoToken, linhToken) {
  const proposal = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: { date: "2026-10-24", makeup: "13:00 - 14:00", shoot: "14:00 - 16:00", room: "Phòng B" },
  });
  assert.equal(proposal.status, 200);
  const accepted = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: proposal.body.proposal.id },
  });
  assert.equal(accepted.status, 200);
  const booking = await api(thaoToken)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(booking.status, 201);

  // Jobs are normally created by a paid deposit (R4); this test only needs the assigned job row.
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind)
     SELECT 'job-101', id, 'u-tuan', 'photographer' FROM bookings WHERE code = 'GS-1024'`,
  );
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind)
     SELECT 'job-102', id, 'u-mai', 'makeup' FROM bookings WHERE code = 'GS-1024'`,
  );
}

async function setup(t) {
  const { api, login } = await startApp(t);
  const tokens = {};
  for (const name of ["thao", "linh", "customer2", "tuan", "mai", "staff3"]) {
    tokens[name] = await login(name);
  }
  await createGs1024(api, tokens.thao, tokens.linh);
  return { api, tokens };
}

describe("S5 preview upload (POST /api/staff/jobs/:id/previews)", () => {
  beforeEach(async () => {
    await resetDb();
    for (const name of storedFiles())
      fs.rmSync(path.join(uploadDir, name), { recursive: true, force: true });
  });

  test("S5 upload stores a real PNG under a generated name and shows it on the booking", async (t) => {
    const { api, tokens } = await setup(t);
    const bytes = pngBytes(2048);

    const response = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(bytes, "preview-01.png", "image/png"),
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    const { preview } = response.body;
    assert.equal(preview.id, "prev-01");
    assert.equal(preview.jobId, "job-101");
    assert.equal(preview.size, 2048);
    assert.equal(preview.url, "/api/previews/prev-01");
    assert.match(
      preview.filename,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/u,
    );
    assert.deepEqual(storedFiles(), [preview.filename]);
    assert.deepEqual(fs.readFileSync(path.join(uploadDir, preview.filename)), bytes);

    const booking = await api(tokens.linh)("/bookings/GS-1024");
    assert.equal(booking.status, 200);
    assert.deepEqual(
      booking.body.booking.previews.map((p) => p.id),
      ["prev-01"],
    );
  });

  test("S5 only the assigned staff member may upload", async (t) => {
    const { api, tokens } = await setup(t);
    const attempt = (token, jobId = "job-101") =>
      api(token)(`/staff/jobs/${jobId}/previews`, {
        method: "POST",
        body: form(pngBytes(), "p.png", "image/png"),
      });

    assert.equal((await attempt(undefined)).status, 401);
    assert.equal((await attempt(tokens.linh)).status, 403);
    assert.equal((await attempt(tokens.customer2)).status, 403);
    assert.equal((await attempt(tokens.thao)).status, 403);
    assert.equal((await attempt(tokens.staff3)).status, 403);
    assert.equal((await attempt(tokens.mai)).status, 403);
    assert.equal((await attempt(tokens.tuan, "job-999")).status, 404);
    assert.deepEqual(storedFiles(), []);

    assert.equal((await attempt(tokens.tuan)).status, 201);
  });

  test("S5 a file one byte over 5 MB is refused and the exact limit is accepted", async (t) => {
    const { api, tokens } = await setup(t);

    const over = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(MAX_BYTES + 1), "preview-over.png", "image/png"),
    });
    assert.equal(over.status, 400);
    assert.equal(over.body.error.code, "BAD_REQUEST");
    assert.match(over.body.error.fields.file, /5242880/u);
    assert.deepEqual(storedFiles(), []);

    const exact = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(MAX_BYTES), "preview-exact.png", "image/png"),
    });
    assert.equal(exact.status, 201);
    assert.equal(exact.body.preview.size, MAX_BYTES);
    assert.equal(storedFiles().length, 1);
  });

  test("S5 an HTML file named photo.jpg and declared image/jpeg is refused", async (t) => {
    const { api, tokens } = await setup(t);

    const html = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(Buffer.from("<html><script>alert(1)</script></html>"), "photo.jpg", "image/jpeg"),
    });
    assert.equal(html.status, 400);
    assert.equal(html.body.error.code, "BAD_REQUEST");
    assert.equal(html.body.error.fields.file, "Only JPEG, PNG, and WebP image files are permitted");

    const gif = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(Buffer.from("GIF89a\u0001\u0000\u0001\u0000"), "photo.png", "image/png"),
    });
    assert.equal(gif.status, 400);

    const empty = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(Buffer.alloc(0), "empty.png", "image/png"),
    });
    assert.equal(empty.status, 400);

    const missing = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: new FormData(),
    });
    assert.equal(missing.status, 400);
    assert.ok(missing.body.error.fields.file);

    assert.deepEqual(storedFiles(), []);
    const rows = await pool.query("SELECT count(*)::int AS n FROM previews");
    assert.equal(rows.rows[0].n, 0);
  });

  test("S5 a real JPEG named ../../index.js is stored under a generated name inside UPLOAD_DIR", async (t) => {
    const { api, tokens } = await setup(t);

    const response = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(jpegBytes(), "../../index.js", "text/javascript"),
    });

    assert.equal(response.status, 201);
    assert.match(response.body.preview.filename, /^[0-9a-f-]{36}\.jpg$/u);
    assert.deepEqual(storedFiles(), [response.body.preview.filename]);
    assert.equal(fs.existsSync(path.resolve(uploadDir, "..", "index.js")), false);

    const webp = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(webpBytes(), "x.bin", "application/octet-stream"),
    });
    assert.equal(webp.status, 201);
    assert.match(webp.body.preview.filename, /\.webp$/u);
    assert.equal(storedFiles().length, 2);
  });

  test("S5 UPLOAD_DIR is outside server/src", () => {
    const sourceDir = path.resolve(__dirname, "..", "src");
    assert.equal(path.resolve(uploadDir).startsWith(sourceDir + path.sep), false);
  });
});

describe("S5 preview download (GET /api/previews/:id)", () => {
  beforeEach(async () => {
    await resetDb();
    for (const name of storedFiles())
      fs.rmSync(path.join(uploadDir, name), { recursive: true, force: true });
  });

  test("S5 download is limited to the booking customer, the assigned staff and admin", async (t) => {
    const { api, tokens } = await setup(t);
    const bytes = pngBytes(512);
    const upload = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(bytes, "p.png", "image/png"),
    });
    assert.equal(upload.status, 201);

    for (const name of ["linh", "tuan", "thao"]) {
      const response = await api(tokens[name])("/previews/prev-01");
      assert.equal(response.status, 200, name);
      assert.equal(response.headers.get("Content-Type"), "image/png");
      assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
      assert.deepEqual(response.body, bytes);
    }

    assert.equal((await api()("/previews/prev-01")).status, 401);
    assert.equal((await api(tokens.customer2)("/previews/prev-01")).status, 403);
    assert.equal((await api(tokens.staff3)("/previews/prev-01")).status, 403);
    assert.equal((await api(tokens.mai)("/previews/prev-01")).status, 403);

    const missing = await api(tokens.linh)("/previews/prev-missing");
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");
  });

  test("S5 download type comes from the file bytes, not from the upload", async (t) => {
    const { api, tokens } = await setup(t);
    const upload = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(jpegBytes(), "looks-like.html", "text/html"),
    });
    assert.equal(upload.status, 201);

    const response = await api(tokens.linh)(upload.body.preview.url.replace("/api", ""));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/jpeg");
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  });
});
