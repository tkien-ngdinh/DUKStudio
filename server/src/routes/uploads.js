"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { Router } = require("express");
const multer = require("multer");
const { now } = require("../config/clock");
const { UPLOAD_DIR } = require("../config/env");
const pool = require("../db/pool");
const { ApiError } = require("../middleware/error");
const { requireAuth, requireRole } = require("../middleware/auth");

const MAX_BYTES = 5242880;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ALLOWED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const FORMAT_MESSAGE = "Only JPEG, PNG, and WebP image files are permitted";

const uploadRoot = path.resolve(UPLOAD_DIR);

// Detect the image type from magic bytes only; names and declared MIME types are ignored.
function detectImage(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { type: "image/jpeg", ext: "jpg" };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { type: "image/png", ext: "png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { type: "image/webp", ext: "webp" };
  }
  return null;
}

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 0, parts: 2 },
}).single("file");

function parseUpload(req, res, next) {
  parser(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") {
      return next(
        new ApiError(400, "File exceeds maximum size limit of 5MB", {
          file: "File size must not exceed 5MB (5242880 bytes)",
        }),
      );
    }
    // Any other failure while parsing the multipart stream is caused by the request body.
    return next(
      new ApiError(400, "Invalid upload", {
        file: 'A single image file is required in the "file" field',
      }),
    );
  });
}

async function assertPreviewUploadAllowed(db, job) {
  if (job.kind !== "photographer") {
    throw new ApiError(409, "Preview photos can only be uploaded for photography jobs");
  }
  if (job.booking_status === "Đã hủy") {
    throw new ApiError(409, "Cannot upload previews for a cancelled booking");
  }
  if (job.booking_status === "Hoàn thành") {
    throw new ApiError(409, "Cannot upload previews for a completed booking");
  }
  const { rows: settledRemaining } = await db.query(
    `SELECT 1 FROM payments
     WHERE booking_id = $1
       AND kind = 'remaining'
       AND status IN ('paid', 'reconciliation_pending')
     LIMIT 1`,
    [job.booking_id],
  );
  if (settledRemaining.length > 0) {
    throw new ApiError(409, "Cannot upload previews after the remaining 70% balance has been paid");
  }
}

async function loadJob(req, _res, next) {
  try {
    if (req.params.id.includes("\0")) throw new ApiError(404, `Job ${req.params.id} not found`);
    const { rows } = await pool.query(
      `SELECT sj.id,
              sj.booking_id,
              sj.staff_id,
              sj.kind,
              b.status AS booking_status
       FROM staff_jobs sj
       JOIN bookings b ON b.id = sj.booking_id
       WHERE sj.id = $1`,
      [req.params.id],
    );
    if (!rows[0]) throw new ApiError(404, `Job ${req.params.id} not found`);
    if (rows[0].staff_id !== req.auth.userId) {
      throw new ApiError(403, "Access denied. This job is assigned to another staff member");
    }
    await assertPreviewUploadAllowed(pool, rows[0]);
    req.job = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

async function savePreview(job, file, image) {
  const filename = `${crypto.randomUUID()}.${image.ext}`;
  const target = path.join(uploadRoot, filename);
  const client = await pool.connect();
  let writeAttempted = false;
  try {
    await fs.mkdir(uploadRoot, { recursive: true });
    writeAttempted = true;
    await fs.writeFile(target, file.buffer, { flag: "wx", mode: 0o600 });

    await client.query("BEGIN");
    // Re-check under the bookings row lock to prevent TOCTOU races with concurrent payments/cancels.
    const {
      rows: [lockedBooking],
    } = await client.query("SELECT status FROM bookings WHERE id = $1 FOR UPDATE", [
      job.booking_id,
    ]);
    await assertPreviewUploadAllowed(client, {
      ...job,
      booking_status: lockedBooking?.status,
    });
    await client.query("SELECT pg_advisory_xact_lock(hashtext('gradstudio.previews'))");
    const {
      rows: [sequence],
    } = await client.query(
      `SELECT COALESCE(MAX(substring(id FROM 6)::bigint), 0) AS max_seq
       FROM previews
       WHERE id ~ '^prev-[0-9]+$'`,
    );
    const id = `prev-${String(BigInt(sequence.max_seq) + 1n).padStart(2, "0")}`;
    const { rows } = await client.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes, uploaded_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, uploaded_at`,
      [id, job.id, filename, image.type, file.size, now()],
    );
    await client.query("COMMIT");
    return { id: rows[0].id, filename, uploadedAt: rows[0].uploaded_at };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (writeAttempted && error?.code !== "EEXIST")
      await fs.rm(target, { force: true }).catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function createUploadsRouter() {
  const router = Router();

  router.post(
    "/staff/jobs/:id/previews",
    requireAuth,
    requireRole("staff"),
    loadJob,
    parseUpload,
    async (req, res, next) => {
      try {
        const file = req.file;
        if (!file || file.size === 0) {
          throw new ApiError(400, "File is required", {
            file: 'A non-empty image file is required in the "file" field',
          });
        }
        const image = detectImage(file.buffer);
        if (!image) throw new ApiError(400, "Invalid file format", { file: FORMAT_MESSAGE });

        const saved = await savePreview(req.job, file, image);
        res.status(201).json({
          success: true,
          preview: {
            id: saved.id,
            jobId: req.job.id,
            filename: saved.filename,
            url: `/api/previews/${saved.id}`,
            size: file.size,
            uploadedAt: new Date(saved.uploadedAt).toISOString(),
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    "/previews/:id",
    requireAuth,
    requireRole("customer", "staff", "admin"),
    async (req, res, next) => {
      try {
        if (req.params.id.includes("\0"))
          throw new ApiError(404, `Preview ${req.params.id} not found`);
        const { rows } = await pool.query(
          `SELECT pr.storage_name, pr.content_type, b.customer_id, sj.staff_id
         FROM previews pr
         JOIN staff_jobs sj ON sj.id = pr.job_id
         JOIN bookings b ON b.id = sj.booking_id
         WHERE pr.id = $1`,
          [req.params.id],
        );
        const row = rows[0];
        if (!row) throw new ApiError(404, `Preview ${req.params.id} not found`);

        const { role, userId } = req.auth;
        const allowed =
          role === "admin" ||
          (role === "customer" && row.customer_id === userId) ||
          (role === "staff" && row.staff_id === userId);
        if (!allowed) throw new ApiError(403, "Access denied.");

        const safeName =
          typeof row.storage_name === "string" &&
          path.basename(row.storage_name) === row.storage_name &&
          row.storage_name !== "." &&
          row.storage_name !== "..";
        if (!safeName || !ALLOWED_CONTENT_TYPES.has(row.content_type)) {
          throw new ApiError(404, `Preview ${req.params.id} not found`);
        }

        let data;
        try {
          data = await fs.readFile(path.join(uploadRoot, row.storage_name));
        } catch (error) {
          if (error.code === "ENOENT")
            throw new ApiError(404, `Preview ${req.params.id} not found`);
          throw error;
        }
        res.set({
          "Content-Type": row.content_type,
          "Content-Length": data.length,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=0",
        });
        res.send(data);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}

module.exports = { createUploadsRouter };
