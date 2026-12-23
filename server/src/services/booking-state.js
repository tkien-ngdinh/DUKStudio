"use strict";

const { ApiError } = require("../middleware/error");

const BOOKING_STATUSES = Object.freeze(["Chờ cọc 30%", "Đã đặt lịch", "Đã hủy", "Hoàn thành"]);

function derivePaymentStatus(hasPaidDeposit, hasPaidRemaining) {
  if (hasPaidRemaining) return "Đã thanh toán đủ";
  if (hasPaidDeposit) return "Đã cọc 30%";
  return "Chưa cọc";
}

function derivePhotoStatus(row, hasSelection, previewCount) {
  if (row.status === "Hoàn thành" || row.completed_at !== null) return "Đã nhận ảnh";
  if (row.final_link !== null) return "Đã có link ảnh cuối";
  if (hasSelection) return "Đã chọn ảnh";
  if (previewCount > 0) return "Chờ chọn ảnh";
  return "Chưa có ảnh";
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

function guardDepositAction(
  state,
  { allowUnapplied = false, requireUnapplied = false, actionLabel },
) {
  if (state.status === "Đã hủy") {
    return new ApiError(409, `Cannot ${actionLabel} for a cancelled booking`);
  }
  if (state.status === "Hoàn thành") {
    return new ApiError(409, `Cannot ${actionLabel} for a completed booking`);
  }
  if (state.hasPaidDeposit) {
    return new ApiError(409, "The 30% deposit has already been paid");
  }
  if (state.status !== "Chờ cọc 30%") {
    return new ApiError(409, `Cannot ${actionLabel}: booking status is '${state.status}'`);
  }
  if (!allowUnapplied && state.hasUnappliedDeposit) {
    return new ApiError(409, "A paid deposit is already awaiting a rescheduled slot");
  }
  if (requireUnapplied && !state.hasUnappliedDeposit) {
    return new ApiError(409, "No unapplied deposit exists to recover");
  }
  return null;
}

function guardRemainingPayment(state) {
  if (state.status === "Đã hủy") {
    return new ApiError(409, "Cannot pay remaining balance for a cancelled booking");
  }
  if (state.status === "Hoàn thành") {
    return new ApiError(409, "Cannot pay remaining balance for a completed booking");
  }
  if (!state.hasPaidDeposit || state.status !== "Đã đặt lịch") {
    return new ApiError(409, "The 30% deposit must be paid before the remaining balance");
  }
  if (state.hasPaidRemaining) {
    return new ApiError(409, "The remaining 70% balance has already been paid");
  }
  if (state.photographerJobStatus !== "Hoàn thành") {
    return new ApiError(
      409,
      "The photography job must be completed before paying the remaining balance",
    );
  }
  if (state.selectedCount === 0) {
    return new ApiError(
      409,
      "At least one photo must be selected before paying the remaining balance",
    );
  }
  return null;
}

/**
 * Single authoritative transition table for all booking lifecycle transitions (R6).
 * Every disallowed status jump produces 409 CONFLICT.
 */
const BOOKING_TRANSITIONS = Object.freeze({
  initiate_deposit: Object.freeze({
    allowedStatuses: Object.freeze(["Chờ cọc 30%"]),
    nextStatus: "Chờ cọc 30%",
    guard: (state) => guardDepositAction(state, { actionLabel: "initiate deposit payment" }),
  }),

  confirm_deposit: Object.freeze({
    allowedStatuses: Object.freeze(["Chờ cọc 30%"]),
    nextStatus: "Đã đặt lịch",
    guard: (state) =>
      guardDepositAction(state, { allowUnapplied: true, actionLabel: "apply deposit payment" }),
  }),

  q2_recover_deposit: Object.freeze({
    allowedStatuses: Object.freeze(["Chờ cọc 30%"]),
    nextStatus: "Đã đặt lịch",
    guard: (state) =>
      guardDepositAction(state, {
        allowUnapplied: true,
        requireUnapplied: true,
        actionLabel: "recover unapplied deposit",
      }),
  }),

  select_photos: Object.freeze({
    allowedStatuses: Object.freeze(["Đã đặt lịch"]),
    nextStatus: "Đã đặt lịch",
    guard(state) {
      if (state.status === "Đã hủy") {
        return new ApiError(409, "Cannot select photos for a cancelled booking");
      }
      if (state.status === "Hoàn thành") {
        return new ApiError(409, "Photo selection is locked after the booking is completed");
      }
      if (state.hasPaidRemaining) {
        return new ApiError(
          409,
          "Photo selection is locked after the remaining balance has been paid",
        );
      }
      if (state.finalLink !== null) {
        return new ApiError(
          409,
          "Photo selection is locked after the final photo link has been attached",
        );
      }
      if (state.status !== "Đã đặt lịch") {
        return new ApiError(409, "The 30% deposit must be paid before selecting photos");
      }
      return null;
    },
  }),

  initiate_remaining: Object.freeze({
    allowedStatuses: Object.freeze(["Đã đặt lịch"]),
    nextStatus: "Đã đặt lịch",
    guard: guardRemainingPayment,
  }),

  confirm_remaining: Object.freeze({
    allowedStatuses: Object.freeze(["Đã đặt lịch"]),
    nextStatus: "Đã đặt lịch",
    guard: guardRemainingPayment,
  }),

  attach_final_link: Object.freeze({
    allowedStatuses: Object.freeze(["Đã đặt lịch"]),
    nextStatus: "Đã đặt lịch",
    guard(state) {
      if (state.status === "Đã hủy") {
        return new ApiError(409, "Cannot add the final link for a cancelled booking");
      }
      if (state.status === "Hoàn thành") {
        return new ApiError(409, "Cannot add the final link for a completed booking");
      }
      if (state.selectedCount === 0) {
        return new ApiError(
          409,
          "Cannot add the final link: the customer has not chosen photos yet",
        );
      }
      if (state.finalLink !== null) {
        return new ApiError(409, "Final link has already been attached for this booking");
      }
      if (state.status !== "Đã đặt lịch") {
        return new ApiError(
          409,
          "Cannot add the final link before the booking deposit is confirmed",
        );
      }
      return null;
    },
  }),

  receive_photos: Object.freeze({
    allowedStatuses: Object.freeze(["Đã đặt lịch"]),
    nextStatus: "Hoàn thành",
    guard(state) {
      if (state.status === "Đã hủy") {
        return new ApiError(409, "Cannot confirm photo receipt for a cancelled booking");
      }
      if (state.status === "Hoàn thành") {
        return new ApiError(409, "Photo receipt has already been confirmed for this booking");
      }
      if (state.selectedCount === 0) {
        return new ApiError(
          409,
          "At least one photo must be selected before confirming photo receipt",
        );
      }
      if (state.status !== "Đã đặt lịch" || !state.hasPaidDeposit) {
        return new ApiError(
          409,
          "Booking must be confirmed with 30% deposit before confirming photo receipt",
        );
      }
      if (!state.hasPaidRemaining) {
        return new ApiError(
          409,
          "Remaining 70% balance must be settled before confirming photo receipt",
        );
      }
      if (state.finalLink === null) {
        return new ApiError(409, "Final photo deliverables archive link has not been attached yet");
      }
      return null;
    },
  }),

  reschedule: Object.freeze({
    allowedStatuses: Object.freeze(["Chờ cọc 30%", "Đã đặt lịch"]),
    nextStatus: (state) => state.status,
    guard(state) {
      if (state.status === "Đã hủy") {
        return new ApiError(409, "Cannot update a cancelled booking");
      }
      if (state.status === "Hoàn thành") {
        return new ApiError(409, "Cannot update a completed booking");
      }
      return null;
    },
  }),

  cancel: Object.freeze({
    allowedStatuses: Object.freeze(["Chờ cọc 30%", "Đã đặt lịch"]),
    nextStatus: "Đã hủy",
    guard(state) {
      if (state.status === "Đã hủy") {
        return new ApiError(409, "Cannot update a cancelled booking");
      }
      if (state.status === "Hoàn thành") {
        return new ApiError(409, "Cannot update a completed booking");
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
  if (!state) {
    throw new ApiError(404, "Booking not found");
  }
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
    nextStatus:
      typeof transition.nextStatus === "function"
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
