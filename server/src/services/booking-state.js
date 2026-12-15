'use strict';

const { ApiError } = require('../middleware/error');

const BOOKING_STATUSES = Object.freeze([
  'Chờ cọc 30%',
  'Đã đặt lịch',
  'Đã hủy',
  'Hoàn thành',
]);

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

/**
 * Loads the booking's authoritative lifecycle state inside an active transaction.
 */
async function loadBookingTransitionState(client, bookingDbId) {
  const { rows } = await client.query(
    `SELECT b.id,
            b.code,
            b.status,
            b.final_link,
            b.completed_at,
            EXISTS (
              SELECT 1 FROM payments pm
              WHERE pm.booking_id = b.id AND pm.kind = 'deposit' AND pm.status = 'paid'
            ) AS has_paid_deposit,
            EXISTS (
              SELECT 1 FROM payments pm
              WHERE pm.booking_id = b.id AND pm.kind = 'remaining' AND pm.status = 'paid'
            ) AS has_paid_remaining,
            EXISTS (
              SELECT 1 FROM payments pm
              WHERE pm.booking_id = b.id AND pm.kind = 'deposit' AND pm.status = 'paid_unapplied'
            ) AS has_unapplied_deposit,
            (
              SELECT COUNT(*)::int FROM selected_photos sp
              WHERE sp.booking_id = b.id
            ) AS selected_count,
            (
              SELECT sj.status FROM staff_jobs sj
              WHERE sj.booking_id = b.id AND sj.kind = 'photographer'
              LIMIT 1
            ) AS photographer_job_status
     FROM bookings b
     WHERE b.id = $1`,
    [bookingDbId],
  );
  if (rows.length === 0) return null;

  const row = rows[0];
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    finalLink: row.final_link ?? null,
    completedAt: row.completed_at ?? null,
    hasPaidDeposit: Boolean(row.has_paid_deposit),
    hasPaidRemaining: Boolean(row.has_paid_remaining),
    hasUnappliedDeposit: Boolean(row.has_unapplied_deposit),
    selectedCount: Number(row.selected_count ?? 0),
    photographerJobStatus: row.photographer_job_status ?? null,
  };
}

/**
 * Single authoritative transition table for booking lifecycle actions.
 * Expanded in R6 to guard every status jump across bookings, gallery, and payments.
 */
const BOOKING_TRANSITIONS = Object.freeze({
  select_photos: Object.freeze({
    allowedStatuses: Object.freeze(['Đã đặt lịch']),
    nextStatus: 'Đã đặt lịch',
    guard(state) {
      if (state.status === 'Đã hủy') {
        return new ApiError(409, 'Cannot select photos for a cancelled booking');
      }
      if (state.status === 'Hoàn thành') {
        return new ApiError(409, 'Photo selection is locked after the booking is completed');
      }
      if (state.hasPaidRemaining) {
        return new ApiError(409, 'Photo selection is locked after the remaining balance has been paid');
      }
      if (state.finalLink !== null) {
        return new ApiError(409, 'Photo selection is locked after the final photo link has been attached');
      }
      if (state.status !== 'Đã đặt lịch') {
        return new ApiError(409, 'The 30% deposit must be paid before selecting photos');
      }
      return null;
    },
  }),
});

/**
 * Validates whether a booking state permits the requested transition action.
 * Throws 409 CONFLICT for any disallowed jump.
 */
function assertBookingTransition(state, action) {
  const transition = BOOKING_TRANSITIONS[action];
  if (!transition) {
    throw new Error(`Unknown booking transition action: ${action}`);
  }
  const refusal = transition.guard(state);
  if (refusal) throw refusal;
  if (!transition.allowedStatuses.includes(state.status)) {
    throw new ApiError(409, `Booking status '${state.status}' does not allow action '${action}'`);
  }
  return {
    nextStatus: typeof transition.nextStatus === 'function'
      ? transition.nextStatus(state)
      : transition.nextStatus,
  };
}

module.exports = {
  BOOKING_STATUSES,
  BOOKING_TRANSITIONS,
  assertBookingTransition,
  derivePaymentStatus,
  derivePhotoStatus,
  loadBookingTransitionState,
};
