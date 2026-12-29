"use strict";

const { Router } = require("express");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");

function requireCustomer(req, _res, next) {
  if (req.auth.role !== "customer") {
    return next(new ApiError(403, "Access denied. Customer role required"));
  }
  return next();
}

function formatReminder(row) {
  return {
    id: `rem-${row.code.slice(3)}-1`,
    bookingId: row.code,
    customerId: row.customer_id,
    title: `Nhắc lịch chụp ngày ${row.shoot_day}`,
    sendAt: row.due_at.toISOString().replace(".000Z", "Z"),
    channels: ["E-mail", "Trong ứng dụng"],
    // A mail sent before due_at was for the time before a reschedule, not for this one.
    emailStatus: row.sent_at && row.sent_at >= row.due_at ? "Đã gửi" : "Chờ gửi",
  };
}

function createRemindersRouter() {
  const router = Router();

  // Ownership is part of the query: only the caller's own, non-cancelled bookings are read.
  router.get("/", requireAuth, requireCustomer, async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        `SELECT b.code, b.customer_id, r.due_at, r.sent_at,
                to_char(b.shoot_date, 'DD/MM') AS shoot_day
         FROM reminders r
         JOIN bookings b ON b.id = r.booking_id
         WHERE b.customer_id = $1
           AND b.status <> 'Đã hủy'
         ORDER BY r.due_at, r.id`,
        [req.auth.userId],
      );
      res.json({ reminders: rows.map(formatReminder) });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = { createRemindersRouter };
