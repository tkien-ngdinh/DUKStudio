"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, beforeEach, describe, test } = require("node:test");

// UPLOAD_DIR must be set before the app modules read the environment.
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradstudio-s5-review-"));
process.env.UPLOAD_DIR = uploadDir;

const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));

const serverDir = path.resolve(__dirname, "..");
const envPath = require.resolve("../src/config/env");

function pngBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return bytes;
}

function form(bytes, filename, type, extraFields = {}) {
  const body = new FormData();
  body.set("file", new Blob([bytes], { type }), filename);
  for (const [name, value] of Object.entries(extraFields)) body.set(name, value);
  return body;
}

function storedFiles() {
  return fs.readdirSync(uploadDir);
}

async function setup(t) {
  const { api, login } = await startApp(t);
  const tokens = {};
  for (const name of ["thao", "linh", "tuan", "superadmin"]) tokens[name] = await login(name);

  const proposal = await api(tokens.thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: { date: "2026-10-24", makeup: "13:00 - 14:00", shoot: "14:00 - 16:00", room: "Phòng B" },
  });
  assert.equal(proposal.status, 200);
  const accepted = await api(tokens.linh)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: proposal.body.proposal.id },
  });
  assert.equal(accepted.status, 200);
  const booking = await api(tokens.thao)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(booking.status, 201);
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind)
     SELECT 'job-101', id, 'u-tuan', 'photographer' FROM bookings WHERE code = 'GS-1024'`,
  );
  return { api, tokens };
}

function loadEnv(extra) {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      'const path = require("node:path"); const c = require(process.argv[1]); console.log(path.resolve(c.UPLOAD_DIR));',
      envPath,
    ],
    {
      cwd: serverDir,
      env: { JWT_SECRET: "test-only-config-value", ...extra },
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

describe("S5 review follow-up: preview ids", () => {
  beforeEach(async () => {
    await resetDb();
    for (const name of storedFiles()) fs.rmSync(path.join(uploadDir, name), { force: true });
  });

  test("S5 preview ids keep counting past prev-99 and ignore other id formats", async (t) => {
    const { api, tokens } = await setup(t);
    const first = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(first.status, 201);
    assert.equal(first.body.preview.id, "prev-01");

    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes) VALUES
         ('prev-99', 'job-101', 'seeded-99.png', 'image/png', 10),
         ('prv-1024-1', 'job-101', 'seeded-other.png', 'image/png', 10)`,
    );
    const next = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "b.png", "image/png"),
    });
    assert.equal(next.status, 201);
    assert.equal(next.body.preview.id, "prev-100");

    const after100 = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "c.png", "image/png"),
    });
    assert.equal(after100.status, 201);
    assert.equal(after100.body.preview.id, "prev-101");
  });
});

describe("S5 review follow-up: rejected uploads", () => {
  beforeEach(async () => {
    await resetDb();
    for (const name of storedFiles()) fs.rmSync(path.join(uploadDir, name), { force: true });
  });

  test("S5 a PDF named photo.png is refused by its magic bytes", async (t) => {
    const { api, tokens } = await setup(t);
    const pdf = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(Buffer.from("%PDF-1.7\n%test"), "photo.png", "image/png"),
    });
    assert.equal(pdf.status, 400);
    assert.equal(pdf.body.error.fields.file, "Only JPEG, PNG, and WebP image files are permitted");
    assert.deepEqual(storedFiles(), []);

    const ok = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "photo.png", "image/png"),
    });
    assert.equal(ok.status, 201);
  });

  test("S5 an unexpected multipart field is refused and stores nothing", async (t) => {
    const { api, tokens } = await setup(t);
    const extra = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png", { jobId: "job-102" }),
    });
    assert.equal(extra.status, 400);
    assert.deepEqual(storedFiles(), []);

    const ok = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(ok.status, 201);
  });

  test("S5 a malformed multipart body answers 400, not 500", async (t) => {
    const { api, tokens } = await setup(t);
    const malformed = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=XX" },
      body: "--XX\r\nthis header has no colon\r\n\r\ndata\r\n--XX--\r\n",
    });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, "BAD_REQUEST");
    assert.deepEqual(storedFiles(), []);

    const ok = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(ok.status, 201);
  });

  test("S5 superadmin may neither upload nor download previews", async (t) => {
    const { api, tokens } = await setup(t);
    const upload = await api(tokens.superadmin)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(upload.status, 403);
    assert.deepEqual(storedFiles(), []);

    const ok = await api(tokens.tuan)("/staff/jobs/job-101/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(ok.status, 201);
    assert.equal((await api(tokens.superadmin)("/previews/prev-01")).status, 403);
    assert.equal((await api(tokens.linh)("/previews/prev-01")).status, 200);
  });
});

describe("S5 review follow-up: default upload directory", () => {
  const sourceDir = path.join(serverDir, "src");

  for (const [label, extra] of [
    ["unset", {}],
    ["empty", { UPLOAD_DIR: "" }],
    ["blank", { UPLOAD_DIR: "   " }],
  ]) {
    test(`S5 ${label} UPLOAD_DIR falls back to ./uploads outside server/src`, () => {
      const resolved = loadEnv(extra);
      assert.equal(resolved, path.join(serverDir, "uploads"));
      assert.equal(resolved.startsWith(sourceDir + path.sep), false);
    });
  }

  test("S5 a configured UPLOAD_DIR is used as given", () => {
    assert.equal(loadEnv({ UPLOAD_DIR: uploadDir }), path.resolve(uploadDir));
  });
});

function webpBytes(size = 64) {
  const bytes = Buffer.alloc(size, 0x20);
  bytes.write("RIFF", 0, "ascii");
  bytes.writeUInt32LE(size - 8, 4);
  bytes.write("WEBP", 8, "ascii");
  return bytes;
}

function loadEnvRaw(extra) {
  const result = spawnSync(
    process.execPath,
    ["-e", "const c = require(process.argv[1]); console.log(c.UPLOAD_DIR);", envPath],
    {
      cwd: serverDir,
      env: { JWT_SECRET: "test-only-config-value", ...extra },
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.ifError(result.error);
  return result;
}

describe("S5 review round 2: UPLOAD_DIR startup guard", () => {
  test("S5 startup refuses an UPLOAD_DIR inside server/src and accepts one outside it", () => {
    const accepted = loadEnvRaw({ UPLOAD_DIR: uploadDir });
    assert.equal(accepted.status, 0, accepted.stderr);

    for (const inside of ["./src", "./src/uploads", path.join(serverDir, "src", "uploads")]) {
      const refused = loadEnvRaw({ UPLOAD_DIR: inside });
      assert.equal(refused.status, 1, `Expected ${inside} to be refused`);
      assert.match(refused.stderr, /\bUPLOAD_DIR\b/u);
    }

    const sibling = loadEnvRaw({ UPLOAD_DIR: "./src-uploads" });
    assert.equal(
      sibling.status,
      0,
      'A sibling directory whose name starts with "src" is outside server/src',
    );
  });
});

describe("S5 review round 2: request edge cases", () => {
  beforeEach(async () => {
    await resetDb();
    for (const name of storedFiles()) fs.rmSync(path.join(uploadDir, name), { force: true });
  });

  async function upload(api, token, body, headers) {
    return api(token)("/staff/jobs/job-101/previews", { method: "POST", body, headers });
  }

  test("S5 a NUL byte in the job or preview id answers 404, not 500", async (t) => {
    const { api, tokens } = await setup(t);

    const job = await api(tokens.tuan)("/staff/jobs/job%00/previews", {
      method: "POST",
      body: form(pngBytes(), "a.png", "image/png"),
    });
    assert.equal(job.status, 404);
    assert.equal(job.body.error.code, "NOT_FOUND");
    assert.deepEqual(storedFiles(), []);

    assert.equal(
      (await upload(api, tokens.tuan, form(pngBytes(), "a.png", "image/png"))).status,
      201,
    );

    const preview = await api(tokens.linh)("/previews/prev%00");
    assert.equal(preview.status, 404);
    assert.equal(preview.body.error.code, "NOT_FOUND");
    assert.equal((await api(tokens.linh)("/previews/prev-01")).status, 200);
  });

  test("S5 two files, a wrong field name and a plain text file field are refused", async (t) => {
    const { api, tokens } = await setup(t);

    const two = form(pngBytes(), "a.png", "image/png");
    two.append("file", new Blob([pngBytes()], { type: "image/png" }), "b.png");
    const twoFiles = await upload(api, tokens.tuan, two);
    assert.equal(twoFiles.status, 400);
    assert.equal(twoFiles.body.error.code, "BAD_REQUEST");

    const wrongName = new FormData();
    wrongName.set("image", new Blob([pngBytes()], { type: "image/png" }), "a.png");
    const wrong = await upload(api, tokens.tuan, wrongName);
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.error.code, "BAD_REQUEST");

    const textField = new FormData();
    textField.set("file", "not a file");
    const text = await upload(api, tokens.tuan, textField);
    assert.equal(text.status, 400);
    assert.equal(text.body.error.code, "BAD_REQUEST");

    assert.deepEqual(storedFiles(), []);
    assert.equal(
      (await upload(api, tokens.tuan, form(pngBytes(), "a.png", "image/png"))).status,
      201,
    );
  });

  test("S5 a JSON body on the upload endpoint answers 400 and stores nothing", async (t) => {
    const { api, tokens } = await setup(t);

    const empty = await upload(api, tokens.tuan, "{}");
    assert.equal(empty.status, 400);
    assert.equal(empty.body.error.code, "BAD_REQUEST");

    const broken = await upload(api, tokens.tuan, "{bad");
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error.code, "BAD_REQUEST");

    assert.deepEqual(storedFiles(), []);
    assert.equal(
      (await upload(api, tokens.tuan, form(pngBytes(), "a.png", "image/png"))).status,
      201,
    );
  });

  test("S5 a WebP upload downloads with the WebP type and the exact bytes", async (t) => {
    const { api, tokens } = await setup(t);
    const bytes = webpBytes(256);

    const created = await upload(api, tokens.tuan, form(bytes, "a.webp", "image/webp"));
    assert.equal(created.status, 201);

    const download = await api(tokens.linh)(created.body.preview.url.replace("/api", ""));
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("Content-Type"), "image/webp");
    assert.equal(download.headers.get("X-Content-Type-Options"), "nosniff");
    assert.deepEqual(download.body, bytes);
  });

  test("S5 a preview whose file is missing from UPLOAD_DIR answers 404", async (t) => {
    const { api, tokens } = await setup(t);
    const created = await upload(api, tokens.tuan, form(pngBytes(), "a.png", "image/png"));
    assert.equal(created.status, 201);
    assert.equal((await api(tokens.linh)("/previews/prev-01")).status, 200);

    fs.rmSync(path.join(uploadDir, created.body.preview.filename));
    const missing = await api(tokens.linh)("/previews/prev-01");
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, "NOT_FOUND");
  });

  test("S5 two parallel uploads get distinct sequential ids", async (t) => {
    const { api, tokens } = await setup(t);

    const [first, second] = await Promise.all([
      upload(api, tokens.tuan, form(pngBytes(), "a.png", "image/png")),
      upload(api, tokens.tuan, form(pngBytes(), "b.png", "image/png")),
    ]);

    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.deepEqual([first.body.preview.id, second.body.preview.id].sort(), [
      "prev-01",
      "prev-02",
    ]);
    assert.equal(storedFiles().length, 2);
  });
});
