'use strict';

const { randomUUID } = require('node:crypto');
const { Router } = require('express');
const { z } = require('zod');
const clock = require('../config/clock');
const pool = require('../db/pool');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ApiError } = require('../middleware/error');
const { validate } = require('../middleware/validate');
const { checkClash } = require('../services/clash');
const { reminderDueAt } = require('../services/reminder');
const { toOffsetIso } = require('../services/vnpay');

function isValidCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidClockTime(value) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/u.test(value);
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const createBookingSchema = z
  .object({
    conversationId: z
      .string({ error: 'Conversation id is required' })
      .trim()
      .min(1, 'Conversation id is required'),
  })
  .strict();

const patchBookingSchema = z
  .object({
    date: z.string().trim().optional(),
    time: z.string().trim().optional(),
    status: z.string().trim().optional(),
    cancelReason: z.string().trim().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const isCancelAttempt = data.status !== undefined || data.cancelReason !== undefined;
    const isRescheduleAttempt = data.date !== undefined || data.time !== undefined;

    if (!isCancelAttempt && !isRescheduleAttempt) {
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'Either date/time to reschedule or status/cancelReason to cancel is required',
      });
      return;
    }

    if (isCancelAttempt && isRescheduleAttempt) {
      ctx.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'Cannot combine reschedule and cancel fields in the same request',
      });
      return;
    }

    if (isCancelAttempt) {
      if (data.status !== 'Đã hủy') {
        ctx.addIssue({
          code: 'custom',
          path: ['status'],
          message: "Status must be 'Đã hủy'",
        });
      }
      if (!data.cancelReason || data.cancelReason.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['cancelReason'],
          message: 'Cancel reason is required',
        });
      }
      return;
    }

    if (!data.date || !isValidCalendarDate(data.date)) {
      ctx.addIssue({
        code: 'custom',
        path: ['date'],
        message: 'Date must be in format YYYY-MM-DD',
      });
    }
    if (!data.time || !isValidClockTime(data.time)) {
      ctx.addIssue({
        code: 'custom',
        path: ['time'],
        message: 'Time must be in format HH:MM',
      });
    }
  });

const finalLinkSchema = z
  .object({
    url: z
      .string({ error: 'Final link must be a valid http or https URL' })
      .trim()
      .min(1, 'Final link must be a valid http or https URL')
      .refine(isValidHttpUrl, 'Final link must be a valid http or https URL'),
  })
  .strict();

async function safeRollback(client) {
  if (!client) return;
  try {
    await client.query('ROLLBACK');
  } catch {
    // Preserve the original failure for the shared error handler.
  }
}

async function appendSystemMessage(client, conversationId, text, timestamp) {
  const { rows } = await client.query(
    'SELECT count(*)::int AS count FROM messages WHERE conversation_id = $1',
    [conversationId],
  );
  const seq = String(rows[0].count + 1).padStart(6, '0');
  const id = `m-z-${seq}-${randomUUID().slice(0, 8)}`;
  await client.query(
    `INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
     VALUES ($1, $2, NULL, $3, $4)`,
    [id, conversationId, text, timestamp],
  );
}

const PG_INT4_MAX = 2147483647;

/**
 * Computes integer VND pricing from catalog package data (R3).
 * Uses pure integer math so deposit + remaining === total without floating-point drift.
 */
function calculateBookingPrice(pkg, participantCount) {
  const totalVnd = pkg.price_unit === 'người'
    ? pkg.price_vnd * participantCount
    : pkg.price_vnd;

  if (!Number.isInteger(totalVnd) || totalVnd <= 0) {
    throw new ApiError(400, 'Invalid package pricing parameters', {
      participantCount: 'Participant count is required for per-person packages',
    });
  }
  if (totalVnd > PG_INT4_MAX) {
    throw new ApiError(400, 'Invalid package pricing parameters', {
      participantCount: 'Participant count exceeds maximum supported booking total',
    });
  }

  const depositVnd = Math.floor((totalVnd * 30 + 50) / 100);
  const remainingVnd = totalVnd - depositVnd;
  return { totalVnd, depositVnd, remainingVnd };
}

/**
 * Serializes schedule availability checks and reservations for the same date
 * and affected resources (staff/room) using sorted advisory transaction locks.
 */
async function lockScheduleResources(client, date, resourceIds) {
  const uniqueSorted = [...new Set(resourceIds.filter(Boolean))].sort();
  for (const resourceId of uniqueSorted) {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('gradstudio.schedule:' || $1 || ':' || $2))",
      [date, resourceId],
    );
  }
}

function derivePaymentStatus(hasPaidDeposit, hasPaidRemaining) {
  if (hasPaidRemaining) return 'Đã thanh toán đủ';
  if (hasPaidDeposit) return 'Đã cọc 30%';
  return 'Chưa cọc';
}

function derivePhotoStatus(row, hasSelection, previewCount) {
  if (row.status === 'Hoàn thành' || row.completed_at !== null) return 'Đã nhận ảnh';
  if (row.final_link !== null) return 'Đã có link ảnh cuối';
  if (hasSelection) return 'Đã chọn ảnh';
  if (previewCount > 0) return 'Chờ chọn ảnh';
  return 'Chưa có ảnh';
}

function formatBookingRow(row, extras, previews, selectedPhotoIds, includeGallery, viewerRole) {
  const booking = {
    id: row.code,
    conversationId: row.conversation_id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    serviceId: row.service_id,
    serviceName: row.service_name,
    packageId: row.package_id,
    packageName: row.package_name,
    extras,
    date: row.shoot_date,
    makeup: row.makeup_start && row.makeup_end && row.makeup_staff_id
      ? {
          start: row.makeup_start,
          end: row.makeup_end,
          staffId: row.makeup_staff_id,
          staffName: row.makeup_staff_name,
        }
      : null,
    shoot: {
      start: row.shoot_start,
      end: row.shoot_end,
      staffId: row.photographer_id,
      staffName: row.photographer_name,
      roomId: row.room_id ?? null,
      roomName: row.room_name ?? null,
    },
    price: {
      total: row.total_vnd,
      deposit: row.deposit_vnd,
      remaining: row.remaining_vnd,
    },
    status: row.status,
    paymentStatus: derivePaymentStatus(row.has_paid_deposit, row.has_paid_remaining),
    photoStatus: derivePhotoStatus(row, row.has_selection, previews.length),
    maxSelect: row.max_select,
    finalLink: row.final_link ?? null,
    cancelReason: row.cancel_reason ?? null,
    createdAt: row.created_at.toISOString(),
  };

  if (row.unapplied_txn_ref && (viewerRole === 'customer' || viewerRole === 'admin')) {
    const receivedAt = row.unapplied_paid_at ?? row.unapplied_received_at
      ?? row.unapplied_created_at;
    booking.unappliedDeposit = {
      transactionId: row.unapplied_txn_ref,
      amount: row.unapplied_amount_vnd,
      receivedAt: receivedAt ? receivedAt.toISOString() : null,
    };
  }

  if (includeGallery) {
    booking.previews = previews;
    booking.selectedPhotoIds = selectedPhotoIds;
  }

  return booking;
}

const BOOKING_BASE_SELECT = `
  SELECT b.id,
         b.code,
         b.conversation_id,
         b.proposal_id,
         b.customer_id,
         cu.name AS customer_name,
         p.service_id,
         sv.name AS service_name,
         b.package_id,
         p.name AS package_name,
         to_char(b.shoot_date, 'YYYY-MM-DD') AS shoot_date,
         to_char(b.shoot_start, 'HH24:MI') AS shoot_start,
         to_char(b.shoot_end, 'HH24:MI') AS shoot_end,
         b.photographer_id,
         pu.name AS photographer_name,
         to_char(b.makeup_start, 'HH24:MI') AS makeup_start,
         to_char(b.makeup_end, 'HH24:MI') AS makeup_end,
         b.makeup_staff_id,
         mu.name AS makeup_staff_name,
         b.room_id,
         r.name AS room_name,
         b.status,
         b.total_vnd,
         b.deposit_vnd,
         b.remaining_vnd,
         b.max_select,
         b.final_link,
         b.cancel_reason,
         b.completed_at,
         b.created_at,
         EXISTS (
           SELECT 1 FROM payments pm
           WHERE pm.booking_id = b.id AND pm.kind = 'deposit' AND pm.status = 'paid'
         ) AS has_paid_deposit,
         EXISTS (
           SELECT 1 FROM payments pm
           WHERE pm.booking_id = b.id AND pm.kind = 'remaining' AND pm.status = 'paid'
         ) AS has_paid_remaining,
         EXISTS (
           SELECT 1 FROM photo_selections ps WHERE ps.booking_id = b.id
         ) AS has_selection,
         up.txn_ref AS unapplied_txn_ref,
         up.amount_vnd AS unapplied_amount_vnd,
         up.processed_at AS unapplied_received_at,
         up.provider_paid_at AS unapplied_paid_at,
         up.created_at AS unapplied_created_at
  FROM bookings b
  JOIN users cu ON cu.id = b.customer_id
  JOIN packages p ON p.id = b.package_id
  JOIN services sv ON sv.id = p.service_id
  JOIN users pu ON pu.id = b.photographer_id
  LEFT JOIN users mu ON mu.id = b.makeup_staff_id
  LEFT JOIN rooms r ON r.id = b.room_id
  LEFT JOIN LATERAL (
    SELECT pm.txn_ref, pm.amount_vnd, pm.processed_at, pm.provider_paid_at, pm.created_at
    FROM payments pm
    WHERE pm.booking_id = b.id AND pm.kind = 'deposit' AND pm.status = 'paid_unapplied'
    ORDER BY pm.created_at DESC, pm.txn_ref DESC
    LIMIT 1
  ) up ON TRUE
`;

async function hydrateBookings(client, rows, includeGallery, viewerRole = 'admin') {
  if (rows.length === 0) return [];

  const bookingIds = rows.map((r) => r.id);
  const conversationIds = rows.map((r) => r.conversation_id).filter(Boolean);

  const extrasMap = new Map();
  if (conversationIds.length > 0) {
    const extrasRes = await client.query(
      `SELECT ce.conversation_id, e.id, e.name
       FROM conversation_extras ce
       JOIN extras e ON e.id = ce.extra_id
       WHERE ce.conversation_id = ANY($1::text[])
       ORDER BY e.id ASC`,
      [conversationIds],
    );
    for (const row of extrasRes.rows) {
      if (!extrasMap.has(row.conversation_id)) {
        extrasMap.set(row.conversation_id, []);
      }
      extrasMap.get(row.conversation_id).push({ id: row.id, name: row.name });
    }
  }

  const previewsMap = new Map();
  const previewsRes = await client.query(
    `SELECT sj.booking_id, pr.id
     FROM previews pr
     JOIN staff_jobs sj ON sj.id = pr.job_id
     WHERE sj.booking_id = ANY($1::int[])
     ORDER BY pr.uploaded_at ASC, pr.id ASC`,
    [bookingIds],
  );
  for (const row of previewsRes.rows) {
    if (!previewsMap.has(row.booking_id)) {
      previewsMap.set(row.booking_id, []);
    }
    previewsMap.get(row.booking_id).push({
      id: row.id,
      url: `/api/previews/${row.id}`,
      alt: `Preview ${row.id}`,
    });
  }

  const selectedMap = new Map();
  if (includeGallery) {
    const selectedRes = await client.query(
      `SELECT booking_id, preview_id
       FROM selected_photos
       WHERE booking_id = ANY($1::int[])
       ORDER BY preview_id ASC`,
      [bookingIds],
    );
    for (const row of selectedRes.rows) {
      if (!selectedMap.has(row.booking_id)) {
        selectedMap.set(row.booking_id, []);
      }
      selectedMap.get(row.booking_id).push(row.preview_id);
    }
  }

  const activeMap = viewerRole === 'customer'
    ? await loadActivePayments(client, bookingIds)
    : new Map();

  return rows.map((row) => {
    const booking = formatBookingRow(
      row,
      extrasMap.get(row.conversation_id) ?? [],
      previewsMap.get(row.id) ?? [],
      selectedMap.get(row.id) ?? [],
      includeGallery,
      viewerRole,
    );
    if (activeMap.has(row.id)) booking.activePayment = activeMap.get(row.id);
    return booking;
  });
}

// A resumable checkout: pending, not past its real-time deadline, stage not yet settled or held.
async function loadActivePayments(client, bookingIds) {
  const { rows } = await client.query(
    `SELECT pm.booking_id, pm.txn_ref, pm.kind, pm.amount_vnd, pm.payment_method,
            pm.expires_at, pm.redirect_url
     FROM payments pm
     JOIN bookings b ON b.id = pm.booking_id AND b.status <> 'Đã hủy'
     WHERE pm.booking_id = ANY($1::int[])
       AND pm.status = 'pending'
       AND pm.expires_at > $2
       AND NOT EXISTS (
         SELECT 1 FROM payments s
         WHERE s.booking_id = pm.booking_id AND s.kind = pm.kind
           AND s.status IN ('paid', 'paid_unapplied', 'reconciliation_pending')
       )
     ORDER BY pm.created_at ASC`,
    [bookingIds, new Date()],
  );
  return new Map(rows.map((row) => [row.booking_id, {
    transactionId: row.txn_ref,
    type: row.kind,
    amount: row.amount_vnd,
    paymentMethod: row.payment_method,
    expiresAt: toOffsetIso(row.expires_at),
    redirectUrl: row.redirect_url,
  }]));
}

async function loadLatePayments(client, bookingId) {
  const { rows } = await client.query(
    `SELECT txn_ref, kind, amount_vnd, provider_paid_at, status
     FROM payments
     WHERE booking_id = $1 AND status = 'received_late'
     ORDER BY provider_paid_at ASC, txn_ref ASC`,
    [bookingId],
  );
  return rows.map((row) => ({
    transactionId: row.txn_ref,
    type: row.kind,
    amount: row.amount_vnd,
    receivedAt: row.provider_paid_at.toISOString(),
    status: row.status,
  }));
}

async function resolveBookingStaff(client, proposal, pkg) {
  let photographerId = proposal.photographer_id;
  if (!photographerId) {
    const { rows } = await client.query(
      `SELECT user_id FROM staff
       WHERE specialty = 'photographer'
       ORDER BY (user_id = 'u-tuan') DESC, user_id ASC
       LIMIT 1`,
    );
    photographerId = rows[0].user_id;
  }

  let makeupStaffId = null;
  if (pkg.makeup_minutes > 0 && proposal.makeup_start && proposal.makeup_end) {
    makeupStaffId = proposal.makeup_staff_id;
    if (!makeupStaffId) {
      const { rows } = await client.query(
        `SELECT user_id FROM staff
         WHERE specialty = 'makeup'
         ORDER BY (user_id = 'u-mai') DESC, user_id ASC
         LIMIT 1`,
      );
      makeupStaffId = rows[0].user_id;
    }
  }

  return { photographerId, makeupStaffId };
}

async function applyQ2Recovery(client, booking, newDate, slot, now) {
  await client.query(
    `UPDATE payments
     SET status = 'paid', processed_at = COALESCE(processed_at, $1)
     WHERE booking_id = $2 AND kind = 'deposit' AND status = 'paid_unapplied'`,
    [now, booking.id],
  );
  await client.query(
    "UPDATE bookings SET status = 'Đã đặt lịch' WHERE id = $1",
    [booking.id],
  );
  await client.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status, updated_at)
     VALUES ($1, $2, $3, 'photographer', 'Chưa bắt đầu', $4)
     ON CONFLICT (booking_id, kind) DO NOTHING`,
    [`job-${booking.code}-photographer`, booking.id, slot.shoot.staffId, now],
  );
  if (slot.makeup) {
    await client.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status, updated_at)
       VALUES ($1, $2, $3, 'makeup', 'Chưa bắt đầu', $4)
       ON CONFLICT (booking_id, kind) DO NOTHING`,
      [`job-${booking.code}-makeup`, booking.id, slot.makeup.staffId, now],
    );
  }

  const earliestTime = slot.makeup ? slot.makeup.start : slot.shoot.start;
  const dueAt = await reminderDueAt(client, newDate, earliestTime);
  await client.query(
    `INSERT INTO reminders (booking_id, due_at)
     VALUES ($1, $2)
     ON CONFLICT (booking_id) DO UPDATE SET due_at = EXCLUDED.due_at`,
    [booking.id, dueAt],
  );
}

async function updatePaidRescheduleArtifacts(client, booking, newDate, slot, now) {
  await client.query(
    'UPDATE staff_jobs SET updated_at = $1 WHERE booking_id = $2',
    [now, booking.id],
  );
  const earliestTime = slot.makeup ? slot.makeup.start : slot.shoot.start;
  const dueAt = await reminderDueAt(client, newDate, earliestTime);
  await client.query(
    'UPDATE reminders SET due_at = $1 WHERE booking_id = $2',
    [dueAt, booking.id],
  );
}

function createBookingsRouter() {
  const router = Router();

  router.post(
    '/',
    requireAuth,
    requireRole('admin'),
    validate(createBookingSchema, 'body', 'Invalid booking payload'),
    async (req, res, next) => {
      const { conversationId } = req.body;
      let client;
      try {
        client = await pool.connect();
        await client.query('BEGIN');

        const convRes = await client.query(
          `SELECT c.id, c.customer_id, c.package_id, c.participant_count,
                  p.price_vnd, p.price_unit, p.makeup_minutes, p.shoot_minutes, p.max_select
           FROM conversations c
           LEFT JOIN packages p ON p.id = c.package_id
           WHERE c.id = $1
           FOR UPDATE OF c`,
          [conversationId],
        );
        if (convRes.rowCount === 0) {
          throw new ApiError(404, `Conversation ${conversationId} not found`);
        }
        const conv = convRes.rows[0];

        const existingBookingRes = await client.query(
          'SELECT id FROM bookings WHERE conversation_id = $1',
          [conversationId],
        );
        if (existingBookingRes.rowCount > 0) {
          throw new ApiError(409, 'A booking already exists for this conversation');
        }

        const agreedRes = await client.query(
          `SELECT id,
                  to_char(shoot_date, 'YYYY-MM-DD') AS shoot_date,
                  to_char(shoot_start, 'HH24:MI') AS shoot_start,
                  to_char(shoot_end, 'HH24:MI') AS shoot_end,
                  photographer_id,
                  to_char(makeup_start, 'HH24:MI') AS makeup_start,
                  to_char(makeup_end, 'HH24:MI') AS makeup_end,
                  makeup_staff_id,
                  room_id
           FROM proposals
           WHERE conversation_id = $1 AND status = 'agreed'
           ORDER BY created_at DESC, id DESC
           LIMIT 1`,
          [conversationId],
        );
        if (agreedRes.rowCount === 0 || !conv.package_id) {
          throw new ApiError(409, 'The customer has not accepted the proposed time yet');
        }
        const proposal = agreedRes.rows[0];

        const { photographerId, makeupStaffId } = await resolveBookingStaff(client, proposal, conv);
        const { totalVnd, depositVnd, remainingVnd } = calculateBookingPrice(conv, conv.participant_count);
        const now = clock.now();

        const insertRes = await client.query(
          `INSERT INTO bookings (
             conversation_id, proposal_id, customer_id, package_id,
             shoot_date, shoot_start, shoot_end, photographer_id,
             makeup_start, makeup_end, makeup_staff_id, room_id,
             status, total_vnd, deposit_vnd, remaining_vnd, max_select, created_at
           ) VALUES (
             $1, $2, $3, $4,
             $5, $6, $7, $8,
             $9, $10, $11, $12,
             'Chờ cọc 30%', $13, $14, $15, $16, $17
           )
           RETURNING code`,
          [
            conversationId,
            proposal.id,
            conv.customer_id,
            conv.package_id,
            proposal.shoot_date,
            proposal.shoot_start,
            proposal.shoot_end,
            photographerId,
            makeupStaffId ? proposal.makeup_start : null,
            makeupStaffId ? proposal.makeup_end : null,
            makeupStaffId,
            proposal.room_id,
            totalVnd,
            depositVnd,
            remainingVnd,
            conv.max_select,
            now,
          ],
        );

        const bookingCode = insertRes.rows[0].code;
        await appendSystemMessage(
          client,
          conversationId,
          `Đã tạo booking ${bookingCode}. Vui lòng thanh toán cọc 30% để giữ lịch chụp.`,
          now,
        );

        const detailRes = await client.query(
          `${BOOKING_BASE_SELECT} WHERE b.code = $1`,
          [bookingCode],
        );
        const [booking] = await hydrateBookings(client, detailRes.rows, true);

        await client.query('COMMIT');
        return res.status(201).json({ booking });
      } catch (error) {
        await safeRollback(client);
        return next(error);
      } finally {
        if (client) client.release();
      }
    },
  );

  router.get(
    '/',
    requireAuth,
    requireRole('customer', 'admin'),
    async (req, res, next) => {
      try {
        const isCustomer = req.auth.role === 'customer';
        const query = isCustomer
          ? `${BOOKING_BASE_SELECT} WHERE b.customer_id = $1 ORDER BY b.id ASC`
          : `${BOOKING_BASE_SELECT} ORDER BY b.id ASC`;
        const params = isCustomer ? [req.auth.userId] : [];
        const { rows } = await pool.query(query, params);
        const bookings = await hydrateBookings(pool, rows, false, req.auth.role);
        return res.status(200).json({ bookings });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.get(
    '/:id',
    requireAuth,
    requireRole('customer', 'admin', 'staff'),
    async (req, res, next) => {
      try {
        if (req.params.id.includes('\0')) {
          return next(new ApiError(404, `Booking ${req.params.id} not found`));
        }
        // Authorize using minimal access-control columns before reading booking details.
        const accessRes = await pool.query(
          `SELECT id, customer_id, photographer_id, makeup_staff_id
           FROM bookings
           WHERE code = $1`,
          [req.params.id],
        );
        if (accessRes.rowCount === 0) {
          return next(new ApiError(404, `Booking ${req.params.id} not found`));
        }

        const accessRow = accessRes.rows[0];
        const { role, userId } = req.auth;
        const isOwner = role === 'customer' && accessRow.customer_id === userId;
        const isAssignedStaff = role === 'staff'
          && (accessRow.photographer_id === userId || accessRow.makeup_staff_id === userId);

        if (role !== 'admin' && !isOwner && !isAssignedStaff) {
          let message = 'Access denied.';
          if (role === 'customer') {
            message = 'Access denied. This booking belongs to another customer';
          } else if (role === 'staff') {
            message = 'Access denied. You are not assigned to this booking';
          }
          return next(new ApiError(403, message));
        }

        const { rows } = await pool.query(
          `${BOOKING_BASE_SELECT} WHERE b.id = $1`,
          [accessRow.id],
        );
        const [booking] = await hydrateBookings(pool, rows, true, role);
        if (role === 'admin') {
          const latePayments = await loadLatePayments(pool, accessRow.id);
          if (latePayments.length > 0) booking.latePayments = latePayments;
        }
        return res.status(200).json({ booking });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.patch(
    '/:id',
    requireAuth,
    requireRole('admin'),
    validate(patchBookingSchema, 'body', 'Invalid booking update'),
    async (req, res, next) => {
      let client;
      try {
        if (req.params.id.includes('\0')) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }
        client = await pool.connect();
        await client.query('BEGIN');

        const existingRes = await client.query(
          `SELECT id, code, conversation_id, package_id, status,
                  photographer_id, makeup_staff_id, room_id
           FROM bookings
           WHERE code = $1
           FOR UPDATE`,
          [req.params.id],
        );
        if (existingRes.rowCount === 0) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }
        const existing = existingRes.rows[0];
        if (existing.status === 'Đã hủy') {
          throw new ApiError(409, 'Cannot update a cancelled booking');
        }
        if (existing.status === 'Hoàn thành') {
          throw new ApiError(409, 'Cannot update a completed booking');
        }

        if (req.body.status === 'Đã hủy') {
          await client.query(
            `UPDATE bookings
             SET status = 'Đã hủy', cancel_reason = $1
             WHERE id = $2`,
            [req.body.cancelReason, existing.id],
          );
          await client.query(
            'DELETE FROM reminders WHERE booking_id = $1 AND sent_at IS NULL',
            [existing.id],
          );
        } else {
          const { date, time } = req.body;
          await lockScheduleResources(client, date, [
            existing.photographer_id,
            existing.makeup_staff_id,
            existing.room_id,
          ]);
          const clashResult = await checkClash(
            {
              date,
              time,
              packageId: existing.package_id,
              makeupArtistId: existing.makeup_staff_id,
              photographerId: existing.photographer_id,
              roomId: existing.room_id,
              ignoreBookingId: existing.code,
            },
            { client },
          );

          if (clashResult.invalid) {
            throw new ApiError(400, 'Invalid booking update', clashResult.invalid);
          }
          if (clashResult.clash) {
            throw new ApiError(409, clashResult.explanation);
          }

          const { slot } = clashResult;
          await client.query(
            `UPDATE bookings
             SET shoot_date = $1,
                 shoot_start = $2,
                 shoot_end = $3,
                 makeup_start = $4,
                 makeup_end = $5
             WHERE id = $6`,
            [
              date,
              slot.shoot.start,
              slot.shoot.end,
              slot.makeup ? slot.makeup.start : null,
              slot.makeup ? slot.makeup.end : null,
              existing.id,
            ],
          );

          const now = clock.now();
          const unappliedRes = await client.query(
            `SELECT txn_ref FROM payments
             WHERE booking_id = $1 AND kind = 'deposit' AND status = 'paid_unapplied'`,
            [existing.id],
          );

          if (unappliedRes.rowCount > 0 && existing.status === 'Chờ cọc 30%') {
            await applyQ2Recovery(client, existing, date, slot, now);
            if (existing.conversation_id) {
              await appendSystemMessage(
                client,
                existing.conversation_id,
                `Studio đã dời lịch ${existing.code} sang ${slot.shoot.start} ngày ${date} và áp dụng tiền cọc thành công.`,
                now,
              );
            }
          } else if (existing.status === 'Đã đặt lịch') {
            await updatePaidRescheduleArtifacts(client, existing, date, slot, now);
            if (existing.conversation_id) {
              await appendSystemMessage(
                client,
                existing.conversation_id,
                `Studio đã cập nhật lịch chụp ${existing.code} sang ${slot.shoot.start} ngày ${date}. Tiền cọc đã thanh toán được giữ nguyên.`,
                now,
              );
            }
          }
        }

        const updatedRes = await client.query(
          `${BOOKING_BASE_SELECT} WHERE b.id = $1`,
          [existing.id],
        );
        const [booking] = await hydrateBookings(client, updatedRes.rows, true);

        await client.query('COMMIT');
        return res.status(200).json({ booking });
      } catch (error) {
        await safeRollback(client);
        return next(error);
      } finally {
        if (client) client.release();
      }
    },
  );

  router.post(
    '/:id/final-link',
    requireAuth,
    requireRole('admin'),
    validate(finalLinkSchema, 'body', 'Invalid final link'),
    async (req, res, next) => {
      let client;
      try {
        if (req.params.id.includes('\0')) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }
        client = await pool.connect();
        await client.query('BEGIN');

        const lockRes = await client.query(
          'SELECT id FROM bookings WHERE code = $1 FOR UPDATE',
          [req.params.id],
        );
        if (lockRes.rowCount === 0) {
          throw new ApiError(404, `Booking ${req.params.id} not found`);
        }

        const { rows } = await client.query(
          `${BOOKING_BASE_SELECT} WHERE b.id = $1`,
          [lockRes.rows[0].id],
        );
        const row = rows[0];
        if (row.status === 'Đã hủy') {
          throw new ApiError(409, 'Cannot add the final link for a cancelled booking');
        }
        const photoStatus = derivePhotoStatus(row, row.has_selection, 0);
        if (photoStatus !== 'Đã chọn ảnh') {
          throw new ApiError(409, 'Cannot add the final link: the customer has not chosen photos yet');
        }

        await client.query(
          'UPDATE bookings SET final_link = $1 WHERE id = $2',
          [req.body.url, row.id],
        );
        await client.query('COMMIT');

        return res.status(200).json({
          booking: {
            id: row.code,
            status: row.status,
            paymentStatus: derivePaymentStatus(row.has_paid_deposit, row.has_paid_remaining),
            photoStatus: 'Đã có link ảnh cuối',
            finalLink: req.body.url,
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

module.exports = { createBookingsRouter, lockScheduleResources };
