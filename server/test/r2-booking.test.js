"use strict";

const assert = require("node:assert/strict");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

async function proposeAndAccept(api, adminToken, customerToken, conversationId, proposalBody) {
  const propRes = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: "POST",
    body: proposalBody,
  });
  assert.equal(propRes.status, 200);
  const proposalId = propRes.body.proposal.id;

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: "POST",
    body: { decision: "accept", proposalId },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.status, "Đã chốt lịch");
  return proposalId;
}

describe("R2 & Bookings API (/api/bookings)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R2 POST /api/bookings enforces auth, admin role, 400 validation, 404, and 409 conflicts", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, maiToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("mai"),
    ]);

    const unauthRes = await api()("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    const customerRes = await api(linhToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(customerRes.status, 403);
    assert.equal(customerRes.body.error.code, "FORBIDDEN");

    const staffRes = await api(maiToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(staffRes.status, 403);
    assert.equal(staffRes.body.error.code, "FORBIDDEN");

    const missingIdRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: {},
    });
    assert.equal(missingIdRes.status, 400);
    assert.equal(missingIdRes.body.error.code, "BAD_REQUEST");
    assert.ok(missingIdRes.body.error.fields);
    assert.ok(missingIdRes.body.error.fields.conversationId);

    const emptyIdRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "" },
    });
    assert.equal(emptyIdRes.status, 400);
    assert.equal(emptyIdRes.body.error.code, "BAD_REQUEST");
    assert.ok(emptyIdRes.body.error.fields.conversationId);

    const malformedJsonRes = await api(thaoToken)("/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json",
    });
    assert.equal(malformedJsonRes.status, 400);
    assert.equal(malformedJsonRes.body.error.code, "BAD_REQUEST");

    const notFoundRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-999" },
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");

    // Fresh c-linh-06 has no agreed proposal yet -> 409 CONFLICT
    const notAgreedRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(notAgreedRes.status, 409);
    assert.equal(notAgreedRes.body.error.code, "CONFLICT");
    assert.equal(typeof notAgreedRes.body.error.message, "string");
    assert.ok(notAgreedRes.body.error.message.length > 0);

    // Pending proposal (not yet accepted by customer) -> 409 CONFLICT
    const pendingPropRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(pendingPropRes.status, 200);
    const pendingBookingRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(pendingBookingRes.status, 409);
    assert.equal(pendingBookingRes.body.error.code, "CONFLICT");

    // Declined proposal -> 409 CONFLICT
    const declineRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "decline", proposalId: pendingPropRes.body.proposal.id },
    });
    assert.equal(declineRes.status, 200);
    const declinedBookingRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(declinedBookingRes.status, 409);
    assert.equal(declinedBookingRes.body.error.code, "CONFLICT");

    // Previously agreed proposal superseded by a new pending proposal -> 409 CONFLICT
    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-25",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const supersedingPropRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(supersedingPropRes.status, 200);
    const supersededBookingRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(supersededBookingRes.status, 409);
    assert.equal(supersededBookingRes.body.error.code, "CONFLICT");
  });

  test("R2 POST /api/bookings creates GS-1024 from agreed proposal, links conversation, and blocks duplicate booking with 409", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    const beforeConv = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(beforeConv.status, 200);
    const beforeMessageCount = beforeConv.body.conversation.messages.length;

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      text: "Studio đề xuất makeup 13:00–14:00 và chụp 14:00–16:00 ngày 24/10 tại Phòng B.",
    });

    const createRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(createRes.status, 201);
    const { booking } = createRes.body;
    assert.ok(booking);
    assert.equal(booking.id, "GS-1024");
    assert.equal(booking.conversationId, "c-linh-06");
    assert.equal(booking.customerId, "u-linh");
    assert.equal(booking.customerName, "Linh");
    assert.equal(booking.serviceId, "svc-tot-nghiep");
    assert.equal(booking.serviceName, "Chụp tốt nghiệp");
    assert.equal(booking.packageId, "pkg-tn-premium");
    assert.equal(booking.packageName, "Gói Tốt nghiệp Premium");
    assert.deepEqual(booking.extras, [{ id: "ex-makeup", name: "Trang điểm" }]);
    assert.equal(booking.date, "2026-10-24");
    assert.deepEqual(booking.makeup, {
      start: "13:00",
      end: "14:00",
      staffId: "u-mai",
      staffName: "Mai",
    });
    assert.deepEqual(booking.shoot, {
      start: "14:00",
      end: "16:00",
      staffId: "u-tuan",
      staffName: "Tuấn",
      roomId: "room-b",
      roomName: "Phòng B",
    });
    assert.deepEqual(booking.price, {
      total: 1800000,
      deposit: 540000,
      remaining: 1260000,
    });
    assert.equal(booking.status, "Chờ cọc 30%");
    assert.equal(booking.paymentStatus, "Chưa cọc");
    assert.equal(booking.photoStatus, "Chưa có ảnh");
    assert.equal(booking.maxSelect, 30);
    assert.deepEqual(booking.previews, []);
    assert.deepEqual(booking.selectedPhotoIds, []);
    assert.equal(booking.finalLink, null);
    assert.equal(booking.cancelReason, null);
    assert.equal(typeof booking.createdAt, "string");
    assert.ok(!Number.isNaN(Date.parse(booking.createdAt)));

    // Conversation now links to GS-1024 and has a system message appended
    const afterConv = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(afterConv.status, 200);
    assert.equal(afterConv.body.conversation.bookingId, "GS-1024");
    assert.ok(afterConv.body.conversation.messages.length > beforeMessageCount);

    // Staff jobs and reminders must NOT be created before deposit succeeds
    const { rows: jobs } = await pool.query("SELECT id FROM staff_jobs");
    assert.equal(jobs.length, 0);
    const { rows: reminders } = await pool.query("SELECT id FROM reminders");
    assert.equal(reminders.length, 0);

    // Creating a second booking from the same conversation returns 409 CONFLICT
    const duplicateRes = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(duplicateRes.status, 409);
    assert.equal(duplicateRes.body.error.code, "CONFLICT");
  });

  test("R2 GET /api/bookings enforces role scoping, omits previews/selectedPhotoIds, and sorts by id", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token, maiToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("mai"),
    ]);

    const unauthRes = await api()("/bookings");
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    const staffRes = await api(maiToken)("/bookings");
    assert.equal(staffRes.status, 403);
    assert.equal(staffRes.body.error.code, "FORBIDDEN");

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const b1 = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(b1.status, 201);
    assert.equal(b1.body.booking.id, "GS-1024");

    await proposeAndAccept(api, thaoToken, customer2Token, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
    });
    const b2 = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-customer2-01" },
    });
    assert.equal(b2.status, 201);
    assert.equal(b2.body.booking.id, "GS-1025");
    assert.equal(b2.body.booking.makeup, null);
    assert.deepEqual(b2.body.booking.extras, []);
    assert.equal(b2.body.booking.shoot.roomId, "room-a");
    assert.equal(b2.body.booking.shoot.roomName, "Phòng A");

    const linhList = await api(linhToken)("/bookings");
    assert.equal(linhList.status, 200);
    assert.deepEqual(
      linhList.body.bookings.map((b) => b.id),
      ["GS-1024"],
    );
    assert.equal(linhList.body.bookings[0].previews, undefined);
    assert.equal(linhList.body.bookings[0].selectedPhotoIds, undefined);
    assert.equal(linhList.body.bookings[0].customerId, "u-linh");
    assert.equal(linhList.body.bookings[0].status, "Chờ cọc 30%");
    assert.equal(linhList.body.bookings[0].paymentStatus, "Chưa cọc");
    assert.equal(linhList.body.bookings[0].photoStatus, "Chưa có ảnh");

    const customer2List = await api(customer2Token)("/bookings");
    assert.equal(customer2List.status, 200);
    assert.deepEqual(
      customer2List.body.bookings.map((b) => b.id),
      ["GS-1025"],
    );

    const adminList = await api(thaoToken)("/bookings");
    assert.equal(adminList.status, 200);
    assert.deepEqual(
      adminList.body.bookings.map((b) => b.id),
      ["GS-1024", "GS-1025"],
    );
    for (const item of adminList.body.bookings) {
      assert.equal(item.previews, undefined);
      assert.equal(item.selectedPhotoIds, undefined);
    }
  });

  test("R2 GET /api/bookings/:id allows owner, admin, and assigned staff; denies others with 403 and 404s unknown id", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token, maiToken, tuanToken, staff3Token] =
      await Promise.all([
        login("thao"),
        login("linh"),
        login("customer2"),
        login("mai"),
        login("tuan"),
        login("staff3"),
      ]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    const unauthRes = await api()("/bookings/GS-1024");
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    for (const token of [linhToken, thaoToken, maiToken, tuanToken]) {
      const okRes = await api(token)("/bookings/GS-1024");
      assert.equal(okRes.status, 200);
      assert.equal(okRes.body.booking.id, "GS-1024");
      assert.ok(Array.isArray(okRes.body.booking.previews));
      assert.ok(Array.isArray(okRes.body.booking.selectedPhotoIds));
    }

    const otherCustomerRes = await api(customer2Token)("/bookings/GS-1024");
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");

    const unassignedStaffRes = await api(staff3Token)("/bookings/GS-1024");
    assert.equal(unassignedStaffRes.status, 403);
    assert.equal(unassignedStaffRes.body.error.code, "FORBIDDEN");

    const notFoundRes = await api(thaoToken)("/bookings/GS-9999");
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");

    const injectionRes = await api(thaoToken)(`/bookings/${encodeURIComponent("' OR '1'='1")}`);
    assert.equal(injectionRes.status, 404);
    assert.equal(injectionRes.body.error.code, "NOT_FOUND");
  });

  test("R2 PATCH /api/bookings/:id handles reschedule clash 409, reschedule 200, cancel 200, validation 400, 403, and 404", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, tuanToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("tuan"),
    ]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    const unauthRes = await api()("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-11-01", time: "10:00" },
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    for (const token of [linhToken, tuanToken]) {
      const forbiddenRes = await api(token)("/bookings/GS-1024", {
        method: "PATCH",
        body: { date: "2026-11-01", time: "10:00" },
      });
      assert.equal(forbiddenRes.status, 403);
      assert.equal(forbiddenRes.body.error.code, "FORBIDDEN");
    }

    const notFoundRes = await api(thaoToken)("/bookings/GS-9999", {
      method: "PATCH",
      body: { date: "2026-11-01", time: "10:00" },
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");

    const badDateRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "24/10/2026", time: "14:00" },
    });
    assert.equal(badDateRes.status, 400);
    assert.equal(badDateRes.body.error.code, "BAD_REQUEST");
    assert.ok(badDateRes.body.error.fields.date);

    const badTimeRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-11-01", time: "25:00" },
    });
    assert.equal(badTimeRes.status, 400);
    assert.equal(badTimeRes.body.error.code, "BAD_REQUEST");
    assert.ok(badTimeRes.body.error.fields.time);

    const emptyPatchRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: {},
    });
    assert.equal(emptyPatchRes.status, 400);
    assert.equal(emptyPatchRes.body.error.code, "BAD_REQUEST");
    assert.ok(emptyPatchRes.body.error.fields);

    const invalidStatusRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã đặt lịch", cancelReason: "Not allowed" },
    });
    assert.equal(invalidStatusRes.status, 400);
    assert.equal(invalidStatusRes.body.error.code, "BAD_REQUEST");
    assert.ok(invalidStatusRes.body.error.fields.status);

    const missingCancelReasonRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "" },
    });
    assert.equal(missingCancelReasonRes.status, 400);
    assert.equal(missingCancelReasonRes.body.error.code, "BAD_REQUEST");
    assert.ok(missingCancelReasonRes.body.error.fields.cancelReason);

    // R1 clash at 09:00 on 2026-10-24 (Mai is busy 08:00-12:00)
    const clashRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "09:00" },
    });
    assert.equal(clashRes.status, 409);
    assert.equal(clashRes.body.error.code, "CONFLICT");
    assert.match(clashRes.body.error.message, /Mai/u);
    assert.match(clashRes.body.error.message, /08:00[–-]12:00/u);

    // Free slot on 2026-11-01 10:00 succeeds
    const rescheduleRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-11-01", time: "10:00" },
    });
    assert.equal(rescheduleRes.status, 200);
    assert.equal(rescheduleRes.body.booking.date, "2026-11-01");
    assert.deepEqual(rescheduleRes.body.booking.makeup, {
      start: "09:00",
      end: "10:00",
      staffId: "u-mai",
      staffName: "Mai",
    });
    assert.deepEqual(rescheduleRes.body.booking.shoot, {
      start: "10:00",
      end: "12:00",
      staffId: "u-tuan",
      staffName: "Tuấn",
      roomId: "room-b",
      roomName: "Phòng B",
    });
    assert.equal(rescheduleRes.body.booking.status, "Chờ cọc 30%");
    assert.equal(rescheduleRes.body.booking.paymentStatus, "Chưa cọc");

    // Cancel booking
    const cancelReason = "Khách báo bận việc gia đình, xin huỷ lịch chụp.";
    const cancelRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.booking.status, "Đã hủy");
    assert.equal(cancelRes.body.booking.cancelReason, cancelReason);
    assert.equal(cancelRes.body.booking.date, "2026-11-01");
  });

  test("R2 PATCH /api/bookings/:id Q4 paid reschedule ignores own busy block, keeps deposit, recalculates reminder, and notifies chat", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    // Seed paid deposit + jobs + reminder for GS-1024
    const { rows: bookingRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    const bookingDbId = bookingRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-dep-q4', $1, 'deposit', 540000, 'paid', CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status) VALUES
         ('job-q4-makeup', $1, 'u-mai', 'makeup', 'Chưa bắt đầu'),
         ('job-q4-photo', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO reminders (booking_id, due_at)
       VALUES ($1, '2026-10-23T06:00:00Z')`,
      [bookingDbId],
    );

    const beforeConv = await api(thaoToken)("/conversations/c-linh-06");
    const beforeMsgCount = beforeConv.body.conversation.messages.length;

    // Reschedule overlapping own slot (2026-10-24 15:00) must ignore self-conflict and succeed
    const rescheduleRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "15:00" },
    });
    assert.equal(rescheduleRes.status, 200);
    assert.equal(rescheduleRes.body.booking.date, "2026-10-24");
    assert.deepEqual(rescheduleRes.body.booking.makeup, {
      start: "14:00",
      end: "15:00",
      staffId: "u-mai",
      staffName: "Mai",
    });
    assert.deepEqual(rescheduleRes.body.booking.shoot, {
      start: "15:00",
      end: "17:00",
      staffId: "u-tuan",
      staffName: "Tuấn",
      roomId: "room-b",
      roomName: "Phòng B",
    });
    assert.equal(rescheduleRes.body.booking.status, "Đã đặt lịch");
    assert.equal(rescheduleRes.body.booking.paymentStatus, "Đã cọc 30%");
    assert.deepEqual(rescheduleRes.body.booking.price, {
      total: 1800000,
      deposit: 540000,
      remaining: 1260000,
    });

    // Existing jobs are preserved without duplicates
    const { rows: jobs } = await pool.query("SELECT id FROM staff_jobs WHERE booking_id = $1", [
      bookingDbId,
    ]);
    assert.equal(jobs.length, 2);

    // Reminder recalculated once from earliest milestone (14:00 UTC+07:00 - 24h = 2026-10-23T07:00:00Z)
    const { rows: reminders } = await pool.query(
      "SELECT due_at FROM reminders WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(reminders.length, 1);
    assert.equal(new Date(reminders[0].due_at).toISOString(), "2026-10-23T07:00:00.000Z");

    // Customer is notified in the linked chat
    const afterConv = await api(thaoToken)("/conversations/c-linh-06");
    assert.ok(afterConv.body.conversation.messages.length > beforeMsgCount);
  });

  test("R2 PATCH /api/bookings/:id Q2 recovery exposes unappliedDeposit, preserves state on clash, and applies deposit atomically on free slot", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, tuanToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("tuan"),
    ]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    const { rows: bookingRows } = await pool.query(
      "SELECT id FROM bookings WHERE code = 'GS-1024'",
    );
    const bookingDbId = bookingRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-dep-unapplied', $1, 'deposit', 540000, 'paid_unapplied', '2026-10-21T09:05:00Z')`,
      [bookingDbId],
    );

    // Customer and Admin see unappliedDeposit while staff do not
    const linhDetail = await api(linhToken)("/bookings/GS-1024");
    assert.equal(linhDetail.status, 200);
    assert.equal(linhDetail.body.booking.status, "Chờ cọc 30%");
    assert.equal(linhDetail.body.booking.paymentStatus, "Chưa cọc");
    assert.deepEqual(linhDetail.body.booking.unappliedDeposit, {
      transactionId: "tx-dep-unapplied",
      amount: 540000,
      receivedAt: "2026-10-21T09:05:00.000Z",
    });

    const thaoDetail = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(thaoDetail.status, 200);
    assert.equal(thaoDetail.body.booking.unappliedDeposit.transactionId, "tx-dep-unapplied");

    const staffDetail = await api(tuanToken)("/bookings/GS-1024");
    assert.equal(staffDetail.status, 200);
    assert.equal(staffDetail.body.booking.unappliedDeposit, undefined);

    // Conflicting reschedule preserves paid_unapplied and creates no jobs/reminders
    const clashRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-24", time: "09:00" },
    });
    assert.equal(clashRes.status, 409);
    const { rows: jobsBefore } = await pool.query(
      "SELECT id FROM staff_jobs WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(jobsBefore.length, 0);

    // Free slot atomically applies deposit, creates jobs & reminder, and clears unappliedDeposit
    const recoverRes = await api(thaoToken)("/bookings/GS-1024", {
      method: "PATCH",
      body: { date: "2026-10-25", time: "14:00" },
    });
    assert.equal(recoverRes.status, 200);
    assert.equal(recoverRes.body.booking.date, "2026-10-25");
    assert.equal(recoverRes.body.booking.status, "Đã đặt lịch");
    assert.equal(recoverRes.body.booking.paymentStatus, "Đã cọc 30%");
    assert.equal(recoverRes.body.booking.unappliedDeposit, undefined);

    const { rows: jobsAfter } = await pool.query(
      "SELECT kind FROM staff_jobs WHERE booking_id = $1 ORDER BY kind ASC",
      [bookingDbId],
    );
    assert.deepEqual(
      jobsAfter.map((j) => j.kind),
      ["makeup", "photographer"],
    );

    const { rows: remindersAfter } = await pool.query(
      "SELECT due_at FROM reminders WHERE booking_id = $1",
      [bookingDbId],
    );
    assert.equal(remindersAfter.length, 1);
  });

  test("R2 POST /api/bookings copies selected photographerId and makeupStaffId from agreed proposal", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      photographerId: "u-staff3",
      makeupStaffId: "u-mai",
    });

    const res = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.booking.shoot.staffId, "u-staff3");
    assert.equal(res.body.booking.shoot.staffName, "Khoa");
    assert.equal(res.body.booking.makeup.staffId, "u-mai");
    assert.equal(res.body.booking.makeup.staffName, "Mai");
  });

  test("R2 POST /api/bookings/:id/final-link checks 400 invalid URL before 409 photoStatus and succeeds when Đã chọn ảnh", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    const unauthRes = await api()("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    const nonAdminRes = await api(linhToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(nonAdminRes.status, 403);
    assert.equal(nonAdminRes.body.error.code, "FORBIDDEN");

    const notFoundRes = await api(thaoToken)("/bookings/GS-9999/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-9999.zip" },
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");

    // Missing or empty URL must return 400 even when photoStatus is still 'Chưa có ảnh'
    const missingUrlRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: {},
    });
    assert.equal(missingUrlRes.status, 400);
    assert.equal(missingUrlRes.body.error.code, "BAD_REQUEST");
    assert.ok(missingUrlRes.body.error.fields.url);

    // Invalid URL must return 400 even when photoStatus is still 'Chưa có ảnh'
    const invalidUrlRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "anh-cuoi-GS-1024" },
    });
    assert.equal(invalidUrlRes.status, 400);
    assert.equal(invalidUrlRes.body.error.code, "BAD_REQUEST");
    assert.ok(invalidUrlRes.body.error.fields.url);

    const nonHttpRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "ftp://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(nonHttpRes.status, 400);
    assert.equal(nonHttpRes.body.error.code, "BAD_REQUEST");
    assert.ok(nonHttpRes.body.error.fields.url);

    // Valid URL while photoStatus !== 'Đã chọn ảnh' -> 409 CONFLICT
    const notReadyRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(notReadyRes.status, 409);
    assert.equal(notReadyRes.body.error.code, "CONFLICT");

    // Advance booking to paid deposit + photo selection in DB, then attach final link
    const { rows: bookingRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    const bookingDbId = bookingRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-dep-1024', $1, 'deposit', 540000, 'paid', CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-1024-photo', $1, 'u-tuan', 'photographer', 'Hoàn thành')`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ('prv-1024-1', 'job-1024-photo', 'prv-1024-1.jpg', 'image/jpeg', 1024)`,
    );
    await pool.query(
      `INSERT INTO photo_selections (booking_id, submitted_at)
       VALUES ($1, CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO selected_photos (booking_id, preview_id)
       VALUES ($1, 'prv-1024-1')`,
      [bookingDbId],
    );

    const finalUrl = "https://files.gradstudio.test/final/GS-1024.zip";
    const okRes = await api(thaoToken)("/bookings/GS-1024/final-link", {
      method: "POST",
      body: { url: finalUrl },
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(okRes.body, {
      booking: {
        id: "GS-1024",
        status: "Đã đặt lịch",
        paymentStatus: "Đã cọc 30%",
        photoStatus: "Đã có link ảnh cuối",
        finalLink: finalUrl,
      },
    });
  });

  test("R2 PATCH /api/bookings/:id serializes concurrent Q2 recoveries for the same staff and room", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const b1 = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(b1.status, 201);

    // Create a second booking for customer2 using the same photographer (Tuấn) and room (Phòng B)
    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-customer2-01'");
    const conv2Res = await api(customer2Token)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-25",
        message: "Em muốn đặt gói Premium ngày 25/10.",
      },
    });
    assert.equal(conv2Res.status, 201);
    const conv2Id = conv2Res.body.conversation.id;

    await proposeAndAccept(api, thaoToken, customer2Token, conv2Id, {
      date: "2026-10-25",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const b2 = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: conv2Id },
    });
    assert.equal(b2.status, 201);

    const { rows: bookingRows } = await pool.query("SELECT id, code FROM bookings ORDER BY id ASC");
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at) VALUES
         ('tx-q2-1024', $1, 'deposit', 540000, 'paid_unapplied', '2026-10-21T09:05:00Z'),
         ('tx-q2-1025', $2, 'deposit', 540000, 'paid_unapplied', '2026-10-21T09:06:00Z')`,
      [bookingRows[0].id, bookingRows[1].id],
    );

    const [res1, res2] = await Promise.all([
      api(thaoToken)("/bookings/GS-1024", {
        method: "PATCH",
        body: { date: "2026-10-26", time: "14:00" },
      }),
      api(thaoToken)("/bookings/GS-1025", {
        method: "PATCH",
        body: { date: "2026-10-26", time: "14:00" },
      }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const loserCode = res1.status === 409 ? "GS-1024" : "GS-1025";
    const loserDbId = res1.status === 409 ? bookingRows[0].id : bookingRows[1].id;
    const loserDetail = await api(thaoToken)(`/bookings/${loserCode}`);
    assert.equal(loserDetail.status, 200);
    assert.equal(loserDetail.body.booking.status, "Chờ cọc 30%");
    assert.equal(loserDetail.body.booking.paymentStatus, "Chưa cọc");
    assert.ok(loserDetail.body.booking.unappliedDeposit);

    const { rows: loserJobs } = await pool.query(
      "SELECT id FROM staff_jobs WHERE booking_id = $1",
      [loserDbId],
    );
    assert.equal(loserJobs.length, 0);
  });

  test("R2 concurrent POST /api/bookings and POST /api/conversations/:id/propose-time never leave a booked thread with a pending proposal", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });

    const [bookRes, propRes] = await Promise.all([
      api(thaoToken)("/bookings", {
        method: "POST",
        body: { conversationId: "c-linh-06" },
      }),
      api(thaoToken)("/conversations/c-linh-06/propose-time", {
        method: "POST",
        body: {
          date: "2026-10-27",
          makeup: "13:00 - 14:00",
          shoot: "14:00 - 16:00",
          room: "Phòng B",
        },
      }),
    ]);

    assert.ok(
      (bookRes.status === 201 && propRes.status === 409) ||
        (bookRes.status === 409 && propRes.status === 200),
      `Expected one operation to win and the other to return 409, got book=${bookRes.status}, propose=${propRes.status}`,
    );

    if (bookRes.status === 201) {
      const convDetail = await api(thaoToken)("/conversations/c-linh-06");
      assert.equal(convDetail.status, 200);
      assert.equal(convDetail.body.conversation.bookingId, "GS-1024");
      const latestProp = convDetail.body.conversation.proposals.at(-1);
      assert.equal(latestProp.status, "agreed");
    }
  });

  test("R2 concurrent POST /api/bookings/:id/final-link allows only one 200 and rejects the second with 409", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await proposeAndAccept(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    const created = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(created.status, 201);

    const { rows: bookingRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    const bookingDbId = bookingRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-dep-atomic', $1, 'deposit', 540000, 'paid', CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-atomic-photo', $1, 'u-tuan', 'photographer', 'Hoàn thành')`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ('prv-atomic-1', 'job-atomic-photo', 'prv-atomic-1.jpg', 'image/jpeg', 1024)`,
    );
    await pool.query(
      `INSERT INTO photo_selections (booking_id, submitted_at)
       VALUES ($1, CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO selected_photos (booking_id, preview_id)
       VALUES ($1, 'prv-atomic-1')`,
      [bookingDbId],
    );

    const urlA = "https://files.gradstudio.test/final/GS-1024-a.zip";
    const urlB = "https://files.gradstudio.test/final/GS-1024-b.zip";
    const [resA, resB] = await Promise.all([
      api(thaoToken)("/bookings/GS-1024/final-link", { method: "POST", body: { url: urlA } }),
      api(thaoToken)("/bookings/GS-1024/final-link", { method: "POST", body: { url: urlB } }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const winnerUrl = resA.status === 200 ? urlA : urlB;
    const detail = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(detail.status, 200);
    assert.equal(detail.body.booking.finalLink, winnerUrl);
    assert.equal(detail.body.booking.photoStatus, "Đã có link ảnh cuối");
  });
});
