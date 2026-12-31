"use strict";

const { Router } = require("express");
const clock = require("../config/clock");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");

const ALLOWED_JOB_STATUSES = new Set(["Chưa bắt đầu", "Đang làm", "Hoàn thành"]);
const STATUS_ERROR_MESSAGE = "Status must be one of: Chưa bắt đầu, Đang làm, Hoàn thành";

function requireStaff(req, _res, next) {
  if (req.auth.role !== "staff") {
    return next(new ApiError(403, "Access denied. Staff role required"));
  }
  return next();
}

async function safeRollback(client) {
  if (!client) return;
  try {
    await client.query("ROLLBACK");
  } catch {
    // Preserve the original failure for the shared error handler.
  }
}

function formatJobListRow(row) {
  const isMakeup = row.role === "makeup";
  const time = isMakeup
    ? `${row.makeup_start} - ${row.makeup_end}`
    : `${row.shoot_start} - ${row.shoot_end}`;
  const location = isMakeup ? "Khu trang điểm, tầng 1" : (row.room_name ?? "Tại chỗ");

  return {
    id: row.id,
    bookingId: row.booking_id,
    role: row.role,
    service: row.service,
    customerName: row.customer_name,
    date: row.shoot_date,
    time,
    location,
    status: row.status,
    previewsCount: row.previews_count,
  };
}

function validatePatchJobBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { body: "Request body must be a JSON object" };
  }

  const unknownEntries = [];
  for (const key of Object.keys(body)) {
    if (key !== "status") {
      unknownEntries.push([key, `Unknown field '${key}'`]);
    }
  }
  if (unknownEntries.length > 0) {
    return Object.fromEntries(unknownEntries);
  }

  if (typeof body.status !== "string" || !ALLOWED_JOB_STATUSES.has(body.status)) {
    return { status: STATUS_ERROR_MESSAGE };
  }

  return null;
}

function createJobsRouter() {
  const router = Router();

  router.get("/", requireAuth, requireStaff, async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        `SELECT sj.id,
                b.code AS booking_id,
                sj.kind AS role,
                p.name AS service,
                cu.name AS customer_name,
                to_char(b.shoot_date, 'YYYY-MM-DD') AS shoot_date,
                to_char(b.shoot_start, 'HH24:MI') AS shoot_start,
                to_char(b.shoot_end, 'HH24:MI') AS shoot_end,
                to_char(b.makeup_start, 'HH24:MI') AS makeup_start,
                to_char(b.makeup_end, 'HH24:MI') AS makeup_end,
                r.name AS room_name,
                sj.status,
                COUNT(pr.id)::int AS previews_count
         FROM staff_jobs sj
         JOIN bookings b ON b.id = sj.booking_id
         JOIN packages p ON p.id = b.package_id
         JOIN users cu ON cu.id = b.customer_id
         LEFT JOIN rooms r ON r.id = b.room_id
         LEFT JOIN previews pr ON pr.job_id = sj.id
         WHERE sj.staff_id = $1
           AND b.status <> 'Đã hủy'
         GROUP BY sj.id, b.code, p.name, cu.name, b.shoot_date,
                  b.shoot_start, b.shoot_end, b.makeup_start, b.makeup_end, r.name
         ORDER BY b.shoot_date ASC,
                  COALESCE(
                    CASE WHEN sj.kind = 'makeup' THEN b.makeup_start ELSE b.shoot_start END,
                    b.shoot_start
                  ) ASC,
                  sj.id ASC`,
        [req.auth.userId],
      );

      return res.status(200).json({ jobs: rows.map(formatJobListRow) });
    } catch (error) {
      return next(error);
    }
  });

  router.patch("/:id", requireAuth, requireStaff, async (req, res, next) => {
    if (req.params.id.includes("\0")) {
      return next(new ApiError(404, `Job ${req.params.id} not found`));
    }
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");

      // Read booking_id first, then lock bookings before staff_jobs to match payments.js lock order.
      const lookup = await client.query("SELECT booking_id FROM staff_jobs WHERE id = $1", [
        req.params.id,
      ]);
      if (lookup.rows.length === 0) {
        throw new ApiError(404, `Job ${req.params.id} not found`);
      }

      const bookingLock = await client.query(
        "SELECT status FROM bookings WHERE id = $1 FOR UPDATE",
        [lookup.rows[0].booking_id],
      );
      if (bookingLock.rows.length === 0) {
        throw new ApiError(404, `Job ${req.params.id} not found`);
      }

      const { rows } = await client.query(
        `SELECT sj.id,
                sj.booking_id,
                sj.staff_id,
                b.code AS booking_code,
                $2::text AS booking_status
         FROM staff_jobs sj
         JOIN bookings b ON b.id = sj.booking_id
         WHERE sj.id = $1
         FOR UPDATE OF sj`,
        [req.params.id, bookingLock.rows[0].status],
      );
      if (rows.length === 0) {
        throw new ApiError(404, `Job ${req.params.id} not found`);
      }

      const jobRow = rows[0];
      if (jobRow.staff_id !== req.auth.userId) {
        throw new ApiError(403, "Access denied. This job is assigned to another staff member");
      }

      const fieldErrors = validatePatchJobBody(req.body);
      if (fieldErrors) {
        throw new ApiError(400, "Invalid job status", fieldErrors);
      }

      if (jobRow.booking_status === "Đã hủy") {
        throw new ApiError(409, "Cannot update a job for a cancelled booking");
      }

      if (jobRow.booking_status === "Hoàn thành") {
        throw new ApiError(409, "Cannot update a job for a completed booking");
      }

      if (req.body.status !== "Hoàn thành") {
        const { rows: settledRemaining } = await client.query(
          `SELECT 1 FROM payments
           WHERE booking_id = $1
             AND kind = 'remaining'
             AND status IN ('paid', 'reconciliation_pending')
           LIMIT 1`,
          [jobRow.booking_id],
        );
        if (settledRemaining.length > 0) {
          throw new ApiError(
            409,
            "Cannot revert a job after the remaining 70% balance has been paid",
          );
        }
      }

      const now = clock.now();
      await client.query("UPDATE staff_jobs SET status = $1, updated_at = $2 WHERE id = $3", [
        req.body.status,
        now,
        jobRow.id,
      ]);
      await client.query("COMMIT");

      return res.status(200).json({
        job: {
          id: jobRow.id,
          bookingId: jobRow.booking_code,
          status: req.body.status,
          updatedAt: now.toISOString(),
        },
      });
    } catch (error) {
      await safeRollback(client);
      return next(error);
    } finally {
      if (client) client.release();
    }
  });

  return router;
}

module.exports = { createJobsRouter };
