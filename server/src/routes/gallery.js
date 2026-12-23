"use strict";

const { Router } = require("express");
const clock = require("../config/clock");
const pool = require("../db/pool");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");
const {
  assertBookingTransition,
  loadBookingTransitionState,
} = require("../services/booking-state");

const MAX_SELECT_CAP = 30;
const SELECT_ALLOWED_FIELDS = new Set(["photoIds", "notes"]);

async function safeRollback(client) {
  if (!client) return;
  try {
    await client.query("ROLLBACK");
  } catch {
    // Preserve the original failure for the shared error handler.
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireBookingCustomer(message) {
  return (req, _res, next) => {
    if (req.auth.role !== "customer") {
      return next(new ApiError(403, message));
    }
    return next();
  };
}

function validateSelectPayload(body, bookingMaxSelect) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, "Invalid selection payload", {
      body: "Request body must be a JSON object",
    });
  }

  const unknownEntries = [];
  for (const key of Object.keys(body)) {
    if (!SELECT_ALLOWED_FIELDS.has(key)) {
      unknownEntries.push([key, `Unknown field '${key}'`]);
    }
  }
  if (unknownEntries.length > 0) {
    throw new ApiError(400, "Invalid selection payload", Object.fromEntries(unknownEntries));
  }

  const { photoIds, notes } = body;
  if (!Array.isArray(photoIds)) {
    throw new ApiError(400, "Invalid selection payload", {
      photoIds: "photoIds is required and must be an array",
    });
  }
  if (photoIds.length === 0) {
    throw new ApiError(400, "Invalid selection payload", {
      photoIds: "At least 1 photo must be selected",
    });
  }

  if (notes !== undefined && typeof notes !== "string") {
    throw new ApiError(400, "Invalid selection payload", {
      notes: "notes must be a string",
    });
  }
  if (typeof notes === "string" && notes.includes("\0")) {
    throw new ApiError(400, "Invalid selection payload", {
      notes: "notes contains invalid characters",
    });
  }

  for (const id of photoIds) {
    if (typeof id !== "string" || id.trim().length === 0 || id !== id.trim() || id.includes("\0")) {
      throw new ApiError(400, "Invalid selection payload", {
        photoIds: "Each photoId must be a non-empty string",
      });
    }
  }

  if (new Set(photoIds).size !== photoIds.length) {
    throw new ApiError(400, "Invalid selection payload", {
      photoIds: "Duplicate preview photo IDs are not allowed",
    });
  }

  const maxAllowed = Math.min(MAX_SELECT_CAP, Number(bookingMaxSelect) || 0);
  if (photoIds.length > maxAllowed) {
    throw new ApiError(400, "Invalid selection payload", {
      photoIds: `Maximum ${maxAllowed} photos can be selected for retouching`,
    });
  }

  const normalizedNotes =
    typeof notes === "string" && notes.trim().length > 0 ? notes.trim() : null;

  return { photoIds, notes: normalizedNotes };
}

function validateReceivePayload(body, req) {
  const contentLength = req.get("content-length");
  const hasBody =
    (contentLength !== undefined && contentLength !== "0") || Boolean(req.get("transfer-encoding"));
  if (hasBody && !req.is("json")) {
    throw new ApiError(400, "Invalid receive payload", {
      body: "Request body must be an empty JSON object",
    });
  }
  if (body === undefined) return;
  if (!isPlainObject(body)) {
    throw new ApiError(400, "Invalid receive payload", {
      body: "Request body must be an empty JSON object",
    });
  }
  const unknownEntries = [];
  for (const key of Object.keys(body)) {
    unknownEntries.push([key, `Unknown field '${key}'`]);
  }
  if (unknownEntries.length > 0) {
    throw new ApiError(400, "Invalid receive payload", Object.fromEntries(unknownEntries));
  }
}

function createGalleryRouter() {
  const router = Router();

  router.post(
    "/:id/select",
    requireAuth,
    requireBookingCustomer("Access denied. Only the booking owner can select photos"),
    async (req, res, next) => {
      if (req.params.id.includes("\0")) {
        return next(new ApiError(404, `Booking ${req.params.id} not found`));
      }

      let client;
      try {
        client = await pool.connect();
        await client.query("BEGIN");

        // Lock and verify booking ownership before inspecting package limits or state.
        const bookingRes = await client.query(
          `SELECT id, code, customer_id, max_select
           FROM bookings
           WHERE code = $1
           FOR UPDATE`,
          [req.params.id],
        );
        if (bookingRes.rowCount === 0) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }
        const booking = bookingRes.rows[0];
        if (booking.customer_id !== req.auth.userId) {
          throw new ApiError(403, "Access denied. Only the booking owner can select photos");
        }

        const { photoIds, notes } = validateSelectPayload(req.body, booking.max_select);

        const state = await loadBookingTransitionState(client, booking.id);
        assertBookingTransition(state, "select_photos");

        const validRes = await client.query(
          `SELECT pr.id
           FROM previews pr
           JOIN staff_jobs sj ON sj.id = pr.job_id
           WHERE sj.booking_id = $1
             AND pr.id = ANY($2::text[])`,
          [booking.id, photoIds],
        );
        const validIds = new Set(validRes.rows.map((row) => row.id));
        const invalidIds = photoIds.filter((id) => !validIds.has(id));
        if (invalidIds.length > 0) {
          throw new ApiError(400, "Invalid photo selection", {
            photoIds: `Invalid preview photo ID(s): ${invalidIds.join(", ")}`,
          });
        }

        const submittedAt = clock.now();
        await client.query(
          `INSERT INTO photo_selections (booking_id, notes, submitted_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (booking_id)
           DO UPDATE SET notes = EXCLUDED.notes, submitted_at = EXCLUDED.submitted_at`,
          [booking.id, notes, submittedAt],
        );
        await client.query("DELETE FROM selected_photos WHERE booking_id = $1", [booking.id]);
        await client.query(
          `INSERT INTO selected_photos (booking_id, preview_id)
           SELECT $1, preview_id
           FROM unnest($2::text[]) AS preview_id`,
          [booking.id, photoIds],
        );

        await client.query("COMMIT");
        return res.status(200).json({
          success: true,
          bookingId: booking.code,
          selectedCount: photoIds.length,
          selectedPhotos: photoIds,
          status: "Đã chọn ảnh",
          submittedAt: submittedAt.toISOString(),
        });
      } catch (error) {
        await safeRollback(client);
        return next(error);
      } finally {
        if (client) client.release();
      }
    },
  );

  router.post(
    "/:id/receive",
    requireAuth,
    requireBookingCustomer(
      "Access denied. Only the customer who owns this booking can confirm receipt",
    ),
    async (req, res, next) => {
      if (req.params.id.includes("\0")) {
        return next(new ApiError(404, `Booking ${req.params.id} not found`));
      }

      let client;
      try {
        client = await pool.connect();
        await client.query("BEGIN");

        // Lock and verify booking ownership before checking body or completion state.
        const bookingRes = await client.query(
          `SELECT id, code, conversation_id, customer_id
           FROM bookings
           WHERE code = $1
           FOR UPDATE`,
          [req.params.id],
        );
        if (bookingRes.rowCount === 0) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }
        const booking = bookingRes.rows[0];
        if (booking.customer_id !== req.auth.userId) {
          throw new ApiError(
            403,
            "Access denied. Only the customer who owns this booking can confirm receipt",
          );
        }

        validateReceivePayload(req.body, req);

        const state = await loadBookingTransitionState(client, booking.id);
        const { nextStatus } = assertBookingTransition(state, "receive_photos");

        const completedAt = clock.now();
        await client.query(
          `UPDATE bookings
           SET status = $1, completed_at = $2
           WHERE id = $3`,
          [nextStatus, completedAt, booking.id],
        );
        if (booking.conversation_id) {
          await client.query(
            `UPDATE conversations
             SET status = $1
             WHERE id = $2`,
            [nextStatus, booking.conversation_id],
          );
        }

        await client.query("COMMIT");
        return res.status(200).json({
          success: true,
          booking: {
            id: booking.code,
            status: nextStatus,
            hasDeposit: state.hasPaidDeposit,
            hasFinalPayment: state.hasPaidRemaining,
            completedAt: completedAt.toISOString(),
            finalLink: state.finalLink,
          },
        });
      } catch (error) {
        await safeRollback(client);
        return next(error);
      } finally {
        if (client) client.release();
      }
    },
  );

  return router;
}

module.exports = { createGalleryRouter };
