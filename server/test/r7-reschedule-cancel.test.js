"use strict";

const assert = require("node:assert/strict");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

async function createPremiumBooking(api, adminToken, customerToken, conversationId, proposalBody) {
  const propRes = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: "POST",
    body: proposalBody,
  });
  assert.equal(propRes.status, 200);

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId: propRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.status, "Đã chốt lịch");

  const createRes = await api(adminToken)("/bookings", {
    method: "POST",
    body: { conversationId },
  });
  assert.equal(createRes.status, 201);
  return createRes.body.booking;
}

async function promoteToConfirmedBooking(bookingCode, { txnRef, withReminder = true } = {}) {
  const { rows: bookingRows } = await pool.query(
    `UPDATE bookings
     SET status = 'Đã đặt lịch'
     WHERE code = $1
     RETURNING id, shoot_date, shoot_start, makeup_start, photographer_id, makeup_staff_id`,
    [bookingCode],
  );
  const row = bookingRows[0];

  await pool.query(
    `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
     VALUES ($1, $2, 'deposit', 540000, 'paid', CURRENT_TIMESTAMP)`,
    [txnRef, row.id],
  );
  await pool.query(
    `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
     VALUES ($1, $2, $3, 'photographer', 'Chưa bắt đầu')`,
    [`job-${bookingCode}-photo`, row.id, row.photographer_id],
  );
  if (row.makeup_staff_id) {
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ($1, $2, $3, 'makeup', 'Chưa bắt đầu')`,
      [`job-${bookingCode}-makeup`, row.id, row.makeup_staff_id],
    );
  }
  if (withReminder) {
    await pool.query(
      `INSERT INTO reminders (booking_id, due_at)
       VALUES ($1, '2026-10-23T06:00:00Z')`,
      [row.id],
    );
  }
  return row.id;
}

describe("R7 Reschedule, Cancellation, and Clash Check", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R7 admin reschedule runs R1 at new time, rejects clash with reason and preserves old slot, and updates blocks on free slot", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    const gs1024 = await createPremiumBooking(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(gs1024.id, "GS-1024");
    await promoteToConfirmedBooking("GS-1024", { txnRef: "tx-r7-1024" });

    const conv2Res = await api(customer2Token)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-25",
        preferredTime: "14:00",
        extras: ["ex-makeup"],
        message: "Em muốn đặt gói Premium ngày 25/10.",
      },
    });
    assert.equal(conv2Res.status, 201);

    const gs1025 = await createPremiumBooking(
      api,
      thaoToken,
      customer2Token,
      conv2Res.body.conversation.id,
      {
        date: "2026-10-25",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    );
    assert.equal(gs1025.id, "GS-1025");
    await promoteToConfirmedBooking("GS-1025", { txnRef: "tx-r7-1025", withReminder: false });

    // Clashing with Mai's seeded 08:00-12:00 block -> 409 CONFLICT with reason, slot preserved
    const seededClashRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "09:00" },
    });
    assert.equal(seededClashRes.status, 409);
    assert.equal(seededClashRes.body.error.code, "CONFLICT");
    assert.match(seededClashRes.body.error.message, /Mai/u);
    assert.match(seededClashRes.body.error.message, /08:00[–-]12:00/u);

    const afterSeededClash = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(afterSeededClash.status, 200);
    assert.equal(afterSeededClash.body.booking.date, "2026-10-24");
    assert.equal(afterSeededClash.body.booking.makeup.start, "13:00");
    assert.equal(afterSeededClash.body.booking.shoot.start, "14:00");

    // Clashing with another confirmed booking (GS-1025) -> 409 CONFLICT with reason, slot preserved
    const bookingClashRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-25", time: "14:00" },
    });
    assert.equal(bookingClashRes.status, 409);
    assert.equal(bookingClashRes.body.error.code, "CONFLICT");
    assert.match(bookingClashRes.body.error.message, /Mai|Tuấn|Phòng B/u);

    const afterBookingClash = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(afterBookingClash.status, 200);
    assert.equal(afterBookingClash.body.booking.date, "2026-10-24");
    assert.equal(afterBookingClash.body.booking.shoot.start, "14:00");

    // Rescheduling overlapping GS-1024's own slot (15:00) ignores self-blocks and succeeds
    const selfMoveRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "15:00" },
    });
    assert.equal(selfMoveRes.status, 200);
    assert.equal(selfMoveRes.body.booking.status, "Đã đặt lịch");
    assert.equal(selfMoveRes.body.booking.paymentStatus, "Đã cọc 30%");
    assert.equal(selfMoveRes.body.booking.makeup.start, "14:00");
    assert.equal(selfMoveRes.body.booking.makeup.end, "15:00");
    assert.equal(selfMoveRes.body.booking.shoot.start, "15:00");
    assert.equal(selfMoveRes.body.booking.shoot.end, "17:00");

    // Move GS-1024 to 2026-10-26 10:00 -> old slot on 2026-10-24 is freed, new slot is blocked
    const freeMoveRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-26", time: "10:00" },
    });
    assert.equal(freeMoveRes.status, 200);
    assert.equal(freeMoveRes.body.booking.date, "2026-10-26");
    assert.equal(freeMoveRes.body.booking.makeup.start, "09:00");
    assert.equal(freeMoveRes.body.booking.shoot.start, "10:00");

    const oct24Schedule = await api(thaoToken)("/schedule?date=2026-10-24");
    assert.equal(oct24Schedule.status, 200);
    assert.equal(oct24Schedule.body.busy.filter((b) => b.bookingId === "GS-1024").length, 0);

    const oldSlotCheck = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-24",
        time: "14:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(oldSlotCheck.status, 200);
    assert.equal(oldSlotCheck.body.clash, false);

    const newSlotCheck = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-26",
        time: "10:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(newSlotCheck.status, 200);
    assert.equal(newSlotCheck.body.clash, true);
    assert.ok(newSlotCheck.body.conflicts.some((c) => c.bookingId === "GS-1024"));
  });

  test("R7 cancelling a confirmed booking frees its staff and room and removes unsent reminders", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    await createPremiumBooking(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const gs1024DbId = await promoteToConfirmedBooking("GS-1024", {
      txnRef: "tx-r7-cancel-1024",
      withReminder: true,
    });

    const conv2Res = await api(customer2Token)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-25",
        preferredTime: "14:00",
        extras: ["ex-makeup"],
        message: "Em đặt gói Premium ngày 25/10.",
      },
    });
    assert.equal(conv2Res.status, 201);
    const gs1025 = await createPremiumBooking(
      api,
      thaoToken,
      customer2Token,
      conv2Res.body.conversation.id,
      {
        date: "2026-10-25",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    );
    assert.equal(gs1025.id, "GS-1025");

    // Before cancel: GS-1024 holds Mai, Tuan, and Room B on 2026-10-24
    const scheduleBefore = await api(thaoToken)("/schedule?date=2026-10-24");
    assert.equal(scheduleBefore.status, 200);
    assert.equal(scheduleBefore.body.busy.filter((b) => b.bookingId === "GS-1024").length, 3);

    const clashBefore = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-24",
        time: "14:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(clashBefore.status, 200);
    assert.equal(clashBefore.body.clash, true);
    assert.ok(clashBefore.body.conflicts.some((c) => c.bookingId === "GS-1024"));

    const moveBlockedBefore = await api(thaoToken)("/bookings/GS-1025", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "14:00" },
    });
    assert.equal(moveBlockedBefore.status, 409);

    // Admin cancels GS-1024
    const cancelReason = "Khách báo bận việc gia đình, xin huỷ lịch chụp.";
    const cancelRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.booking.status, "Đã hủy");
    assert.equal(cancelRes.body.booking.cancelReason, cancelReason);
    assert.equal(cancelRes.body.booking.date, "2026-10-24");
    assert.equal(cancelRes.body.booking.shoot.start, "14:00");
    assert.equal(cancelRes.body.booking.makeup.start, "13:00");
    assert.deepEqual(cancelRes.body.booking.price, {
      total: 1800000,
      deposit: 540000,
      remaining: 1260000,
    });

    // Conversation status stays unchanged per 03-chat.md
    const convAfter = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(convAfter.status, 200);
    assert.equal(convAfter.body.conversation.status, "Đã chốt lịch");

    // After cancel: schedule, clash-check, and rescheduling GS-1025 see staff and room freed
    const scheduleAfter = await api(thaoToken)("/schedule?date=2026-10-24");
    assert.equal(scheduleAfter.status, 200);
    assert.equal(scheduleAfter.body.busy.filter((b) => b.bookingId === "GS-1024").length, 0);
    assert.equal(scheduleAfter.body.busy.length, 1);
    assert.equal(scheduleAfter.body.busy[0].bookingId, null);

    const clashAfter = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-24",
        time: "14:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(clashAfter.status, 200);
    assert.equal(clashAfter.body.clash, false);
    assert.ok(clashAfter.body.slot);

    const moveFreeAfter = await api(thaoToken)("/bookings/GS-1025", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "14:00" },
    });
    assert.equal(moveFreeAfter.status, 200);
    assert.equal(moveFreeAfter.body.booking.date, "2026-10-24");
    assert.equal(moveFreeAfter.body.booking.shoot.start, "14:00");

    // Unsent reminder for cancelled booking must be deleted
    const { rows: remainingReminders } = await pool.query(
      "SELECT id FROM reminders WHERE booking_id = $1 AND sent_at IS NULL",
      [gs1024DbId],
    );
    assert.equal(remainingReminders.length, 0);
  });

  test("R7 refuses rescheduling or cancelling already cancelled or completed bookings with 409", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    await createPremiumBooking(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });

    const gs1024DbId = await promoteToConfirmedBooking("GS-1024", {
      txnRef: "tx-r7-term-1024",
      withReminder: false,
    });
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ('prev-r7-1', 'job-GS-1024-photo', 'r7-prev.jpg', 'image/jpeg', 1024)`,
    );
    await pool.query(
      "INSERT INTO photo_selections (booking_id, submitted_at) VALUES ($1, CURRENT_TIMESTAMP)",
      [gs1024DbId],
    );
    await pool.query(
      "INSERT INTO selected_photos (booking_id, preview_id) VALUES ($1, 'prev-r7-1')",
      [gs1024DbId],
    );

    const firstCancelReason = "Khách hủy lịch lần đầu.";
    const cancelRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: firstCancelReason },
    });
    assert.equal(cancelRes.status, 200);

    const rescheduleCancelled = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-11-02", time: "14:00" },
    });
    assert.equal(rescheduleCancelled.status, 409);
    assert.equal(rescheduleCancelled.body.error.code, "CONFLICT");

    const duplicateCancel = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Hủy lần hai" },
    });
    assert.equal(duplicateCancel.status, 409);
    assert.equal(duplicateCancel.body.error.code, "CONFLICT");

    const finalLinkCancelled = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(finalLinkCancelled.status, 409);
    assert.equal(finalLinkCancelled.body.error.code, "CONFLICT");

    const cancelledDetail = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(cancelledDetail.status, 200);
    assert.equal(cancelledDetail.body.booking.date, "2026-10-24");
    assert.equal(cancelledDetail.body.booking.cancelReason, firstCancelReason);

    // Completed booking (Hoàn thành) cannot be rescheduled or cancelled
    const gs1025 = await createPremiumBooking(api, thaoToken, customer2Token, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    assert.equal(gs1025.id, "GS-1025");
    await pool.query(
      "UPDATE bookings SET status = 'Hoàn thành', completed_at = CURRENT_TIMESTAMP WHERE code = 'GS-1025'",
    );

    const rescheduleCompleted = await api(thaoToken)("/bookings/GS-1025", {
      method: "PATCH",
      body: { date: "2026-11-03", time: "10:00" },
    });
    assert.equal(rescheduleCompleted.status, 409);
    assert.equal(rescheduleCompleted.body.error.code, "CONFLICT");

    const cancelCompleted = await api(thaoToken)("/bookings/GS-1025", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Cannot cancel completed booking" },
    });
    assert.equal(cancelCompleted.status, 409);
    assert.equal(cancelCompleted.body.error.code, "CONFLICT");

    const completedDetail = await api(thaoToken)("/bookings/GS-1025");
    assert.equal(completedDetail.status, 200);
    assert.equal(completedDetail.body.booking.status, "Hoàn thành");
    assert.equal(completedDetail.body.booking.date, "2026-10-25");
    assert.equal(completedDetail.body.booking.cancelReason, null);
  });

  test("R7 POST /api/schedule/clash-check enforces admin auth, validation, clash explanation, free slot, and ignoreBookingId", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, staff3Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("staff3"),
    ]);

    const payload0900 = {
      date: "2026-10-24",
      time: "09:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    };

    const unauthRes = await api()("/schedule/clash-check", {
      method: "POST",
      body: payload0900,
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    for (const token of [linhToken, staff3Token]) {
      const forbiddenRes = await api(token)("/schedule/clash-check", {
        method: "POST",
        body: payload0900,
      });
      assert.equal(forbiddenRes.status, 403);
      assert.equal(forbiddenRes.body.error.code, "FORBIDDEN");
      assert.equal(forbiddenRes.body.error.message, "Access denied. Admin role required");
    }

    const missingFieldsRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(missingFieldsRes.status, 400);
    assert.equal(missingFieldsRes.body.error.code, "BAD_REQUEST");
    assert.equal(missingFieldsRes.body.error.message, "Invalid clash check payload");
    assert.equal(missingFieldsRes.body.error.fields.date, "Date is required in format YYYY-MM-DD");
    assert.equal(missingFieldsRes.body.error.fields.time, "Time is required in format HH:MM");

    const wrongRoomRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "14:00", roomId: "room-a" },
    });
    assert.equal(wrongRoomRes.status, 400);
    assert.equal(wrongRoomRes.body.error.code, "BAD_REQUEST");
    assert.equal(wrongRoomRes.body.error.fields.roomId, "This package requires Phòng B (room-b)");

    const unknownIgnoreRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "14:00", ignoreBookingId: "GS-9999" },
    });
    assert.equal(unknownIgnoreRes.status, 400);
    assert.equal(unknownIgnoreRes.body.error.code, "BAD_REQUEST");
    assert.ok(unknownIgnoreRes.body.error.fields.ignoreBookingId);

    const unknownExtraFieldRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "14:00", unexpectedField: "value" },
    });
    assert.equal(unknownExtraFieldRes.status, 400);
    assert.equal(unknownExtraFieldRes.body.error.code, "BAD_REQUEST");
    assert.ok(unknownExtraFieldRes.body.error.fields.unexpectedField);

    const clash0900Res = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: payload0900,
    });
    assert.equal(clash0900Res.status, 200);
    assert.equal(clash0900Res.body.clash, true);
    assert.equal(clash0900Res.body.slot, undefined);
    assert.match(clash0900Res.body.explanation, /Mai/u);
    assert.match(clash0900Res.body.explanation, /08:00[–-]12:00/u);
    assert.ok(clash0900Res.body.suggestions.some((s) => s.time === "14:00"));

    const groupClashRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-24",
        time: "12:30",
        packageId: "pkg-tn-nhom",
        makeupArtistId: "u-mai",
        photographerId: "u-staff3",
        roomId: "room-a",
      },
    });
    assert.equal(groupClashRes.status, 200);
    assert.equal(groupClashRes.body.clash, true);
    assert.deepEqual(
      groupClashRes.body.suggestions.map((s) => s.time),
      ["13:00", "14:00", "15:00", "16:00"],
    );

    const free1400Res = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "14:00" },
    });
    assert.equal(free1400Res.status, 200);
    assert.equal(free1400Res.body.clash, false);
    assert.deepEqual(free1400Res.body.conflicts, []);
    assert.deepEqual(free1400Res.body.suggestions, []);
    assert.deepEqual(free1400Res.body.slot, {
      makeup: { start: "13:00", end: "14:00", staffId: "u-mai", staffName: "Mai" },
      shoot: {
        start: "14:00",
        end: "16:00",
        staffId: "u-tuan",
        staffName: "Tuấn",
        roomId: "room-b",
        roomName: "Phòng B",
      },
    });

    // Confirmed GS-1024 blocks 15:00 unless ignoreBookingId is GS-1024
    await createPremiumBooking(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    await promoteToConfirmedBooking("GS-1024", {
      txnRef: "tx-r7-ignore-1024",
      withReminder: false,
    });

    const selfBlockedRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "15:00" },
    });
    assert.equal(selfBlockedRes.status, 200);
    assert.equal(selfBlockedRes.body.clash, true);

    const selfIgnoredRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: { ...payload0900, time: "15:00", ignoreBookingId: "GS-1024" },
    });
    assert.equal(selfIgnoredRes.status, 200);
    assert.equal(selfIgnoredRes.body.clash, false);
    assert.equal(selfIgnoredRes.body.slot.shoot.start, "15:00");
  });

  test("R7 POST /api/schedule/clash-check handles malformed JSON, SQL-shaped inputs, __proto__ key, and outside opening hours", async (t) => {
    const { api, login } = await startApp(t);
    const thaoToken = await login("thao");

    const malformedRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json",
    });
    assert.equal(malformedRes.status, 400);
    assert.equal(malformedRes.body.error.code, "BAD_REQUEST");

    for (const injection of ["' OR '1'='1", "'; DROP TABLE users; --"]) {
      const sqliRes = await api(thaoToken)("/schedule/clash-check", {
        method: "POST",
        body: {
          date: injection,
          time: "14:00",
          packageId: injection,
          makeupArtistId: injection,
          photographerId: injection,
          roomId: "room-b",
          ignoreBookingId: injection,
        },
      });
      assert.equal(sqliRes.status, 400);
      assert.equal(sqliRes.body.error.code, "BAD_REQUEST");
    }

    const protoRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"date":"2026-10-24","time":"14:00","packageId":"pkg-tn-premium","makeupArtistId":"u-mai","photographerId":"u-tuan","roomId":"room-b","__proto__":"pollute"}',
    });
    assert.equal(protoRes.status, 400);
    assert.equal(protoRes.body.error.code, "BAD_REQUEST");

    // 08:00 Premium needs 07:00-08:00 makeup before 08:00 opening hours -> studio clash
    const earlyRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-25",
        time: "08:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(earlyRes.status, 200);
    assert.equal(earlyRes.body.clash, true);
    assert.ok(earlyRes.body.conflicts.some((c) => c.resourceId === "studio"));

    // Positive control still works after SQLi and __proto__ probes
    const validRes = await api(thaoToken)("/schedule/clash-check", {
      method: "POST",
      body: {
        date: "2026-10-24",
        time: "14:00",
        packageId: "pkg-tn-premium",
        makeupArtistId: "u-mai",
        photographerId: "u-tuan",
        roomId: "room-b",
      },
    });
    assert.equal(validRes.status, 200);
    assert.equal(validRes.body.clash, false);
  });

  test("R7 handles pkg-ky-yeu without makeup or room, paid_unapplied cancel guard, sent reminder preservation, and concurrent cancel vs reschedule", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    // 1. No-makeup, no-room pkg-ky-yeu reschedule (outside hours 409, valid 200) and cancel
    const convYearbook = await api(customer2Token)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-ky-yeu",
        preferredDate: "2026-10-25",
        preferredTime: "09:00",
        participantCount: 10,
        message: "Lớp em cần chụp kỷ yếu.",
      },
    });
    assert.equal(convYearbook.status, 201);

    const yearbookBooking = await createPremiumBooking(
      api,
      thaoToken,
      customer2Token,
      convYearbook.body.conversation.id,
      {
        date: "2026-10-25",
        makeup: null,
        shoot: "09:00 - 12:00",
        room: null,
        photographerId: "u-tuan",
      },
    );
    assert.equal(yearbookBooking.id, "GS-1024");
    assert.equal(yearbookBooking.makeup, null);
    assert.equal(yearbookBooking.shoot.roomId, null);

    const outOfHoursRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-25", time: "17:00" },
    });
    assert.equal(outOfHoursRes.status, 409);
    assert.equal(outOfHoursRes.body.error.code, "CONFLICT");

    const moveYearbookRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-25", time: "15:00" },
    });
    assert.equal(moveYearbookRes.status, 200);
    assert.equal(moveYearbookRes.body.booking.makeup, null);
    assert.equal(moveYearbookRes.body.booking.shoot.roomId, null);
    assert.equal(moveYearbookRes.body.booking.shoot.roomName, null);
    assert.equal(moveYearbookRes.body.booking.shoot.start, "15:00");
    assert.equal(moveYearbookRes.body.booking.shoot.end, "18:00");

    // 2. Cancelling a paid_unapplied booking prevents subsequent Q2 recovery reschedule
    const { rows: yRows } = await pool.query("SELECT id FROM bookings WHERE code = 'GS-1024'");
    const yDbId = yRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-r7-unapplied', $1, 'deposit', 540000, 'paid_unapplied', CURRENT_TIMESTAMP)`,
      [yDbId],
    );
    const cancelUnapplied = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Khách hủy trước khi xếp lịch bù." },
    });
    assert.equal(cancelUnapplied.status, 200);
    assert.equal(cancelUnapplied.body.booking.status, "Đã hủy");

    const recoveryAfterCancel = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-26", time: "10:00" },
    });
    assert.equal(recoveryAfterCancel.status, 409);
    const { rows: unappliedJobs } = await pool.query(
      "SELECT id FROM staff_jobs WHERE booking_id = $1",
      [yDbId],
    );
    assert.equal(unappliedJobs.length, 0);

    // 3. Sent reminders (sent_at IS NOT NULL) are preserved on cancel, and concurrent reschedule vs cancel stays atomic
    const linhBooking = await createPremiumBooking(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(linhBooking.id, "GS-1025");
    const gs1025DbId = await promoteToConfirmedBooking("GS-1025", {
      txnRef: "tx-r7-sent-rem",
      withReminder: true,
    });
    await pool.query(
      "UPDATE reminders SET sent_at = '2026-10-23T12:00:00Z' WHERE booking_id = $1",
      [gs1025DbId],
    );

    const [moveConcurrent, cancelConcurrent] = await Promise.all([
      api(thaoToken)("/bookings/GS-1025", {
        method: "PATCH",
        body: { date: "2026-10-26", time: "14:00" },
      }),
      api(thaoToken)("/bookings/GS-1025", {
        method: "PATCH",
        body: { status: "Đã hủy", cancelReason: "Hủy đồng thời với đổi giờ." },
      }),
    ]);
    assert.equal(cancelConcurrent.status, 200);
    assert.ok([200, 409].includes(moveConcurrent.status));

    const finalDetail = await api(thaoToken)("/bookings/GS-1025");
    assert.equal(finalDetail.status, 200);
    assert.equal(finalDetail.body.booking.status, "Đã hủy");

    const { rows: sentReminders } = await pool.query(
      "SELECT sent_at FROM reminders WHERE booking_id = $1",
      [gs1025DbId],
    );
    assert.equal(sentReminders.length, 1);
    assert.ok(sentReminders[0].sent_at !== null);
  });
});
