"use strict";

const assert = require("node:assert/strict");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

async function createBookingFromThread(
  api,
  adminToken,
  customerToken,
  conversationId,
  proposalBody,
) {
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

  const bookingRes = await api(adminToken)("/bookings", {
    method: "POST",
    body: { conversationId },
  });
  assert.equal(bookingRes.status, 201);
  return bookingRes.body.booking;
}

describe("S4 Ownership, Role Access, and List Scoping", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("S4 missing or invalid token gets 401 across booking, conversation, schedule, and staff job endpoints", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, tuanToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("tuan"),
    ]);

    const gs1024 = await createBookingFromThread(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(gs1024.id, "GS-1024");

    const { rows: bookingRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-101', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [bookingRows[0].id],
    );

    const protectedRequests = [
      ["/bookings", { method: "POST", body: { conversationId: "c-linh-06" } }],
      ["/bookings", { method: "GET" }],
      ["/bookings/GS-1024", { method: "GET" }],
      ["/bookings/GS-1024", { method: "PATCH", body: { date: "2026-11-01", time: "10:00" } }],
      [
        "/bookings/GS-1024/final-link",
        { method: "POST", body: { url: "https://files.gradstudio.test/final/GS-1024.zip" } },
      ],
      ["/conversations", { method: "GET" }],
      [
        "/conversations",
        {
          method: "POST",
          body: { packageId: "pkg-tn-premium", preferredDate: "2026-10-25", message: "Hi" },
        },
      ],
      ["/conversations/c-linh-06", { method: "GET" }],
      ["/conversations/c-linh-06/messages", { method: "POST", body: { text: "Hello" } }],
      [
        "/conversations/c-linh-06/propose-time",
        {
          method: "POST",
          body: {
            date: "2026-10-25",
            makeup: "13:00 - 14:00",
            shoot: "14:00 - 16:00",
            room: "Phòng B",
          },
        },
      ],
      [
        "/conversations/c-linh-06/respond-proposal",
        { method: "POST", body: { decision: "accept", proposalId: "prop-1" } },
      ],
      ["/schedule?date=2026-10-24", { method: "GET" }],
      [
        "/schedule/clash-check",
        {
          method: "POST",
          body: {
            date: "2026-10-24",
            time: "14:00",
            packageId: "pkg-tn-premium",
            makeupArtistId: "u-mai",
            photographerId: "u-tuan",
            roomId: "room-b",
          },
        },
      ],
      ["/staff/jobs", { method: "GET" }],
      ["/staff/jobs/job-101", { method: "PATCH", body: { status: "Đang làm" } }],
    ];

    for (const [path, opts] of protectedRequests) {
      const noTokenRes = await api()(path, opts);
      assert.equal(noTokenRes.status, 401, `Expected 401 without token for ${opts.method} ${path}`);
      assert.equal(noTokenRes.body.error.code, "UNAUTHORIZED");

      const badBearerRes = await api("invalid-jwt-token")(path, opts);
      assert.equal(
        badBearerRes.status,
        401,
        `Expected 401 for bad token on ${opts.method} ${path}`,
      );
      assert.equal(badBearerRes.body.error.code, "UNAUTHORIZED");

      const wrongSchemeRes = await api()(path, {
        ...opts,
        headers: { Authorization: `Token ${thaoToken}` },
      });
      assert.equal(
        wrongSchemeRes.status,
        401,
        `Expected 401 for non-Bearer scheme on ${opts.method} ${path}`,
      );
      assert.equal(wrongSchemeRes.body.error.code, "UNAUTHORIZED");
    }

    // Positive controls confirming all target routes are live when authenticated
    assert.equal((await api(linhToken)("/bookings")).status, 200);
    assert.equal((await api(linhToken)("/conversations")).status, 200);
    assert.equal((await api(thaoToken)("/schedule?date=2026-10-24")).status, 200);
    assert.equal((await api(tuanToken)("/staff/jobs")).status, 200);
  });

  test("S4 GET /api/bookings, GET /api/conversations, and GET /api/staff/jobs return only records the caller may view", async (t) => {
    const { api, login } = await startApp(t);
    const [
      thaoToken,
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("mai"),
      login("tuan"),
      login("staff3"),
      login("superadmin"),
    ]);

    const gs1024 = await createBookingFromThread(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      photographerId: "u-tuan",
      makeupStaffId: "u-mai",
    });
    assert.equal(gs1024.id, "GS-1024");

    const gs1025 = await createBookingFromThread(api, thaoToken, customer2Token, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
      photographerId: "u-staff3",
    });
    assert.equal(gs1025.id, "GS-1025");

    const convLinh2Res = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-co-ban",
        preferredDate: "2026-10-27",
        preferredTime: "09:00",
        message: "Em đặt thêm lịch khác cho bạn.",
      },
    });
    assert.equal(convLinh2Res.status, 201);
    const gs1026 = await createBookingFromThread(
      api,
      thaoToken,
      linhToken,
      convLinh2Res.body.conversation.id,
      {
        date: "2026-10-27",
        makeup: "",
        shoot: "09:00 - 10:00",
        room: "Phòng A",
        photographerId: "u-tuan",
      },
    );
    assert.equal(gs1026.id, "GS-1026");

    const { rows: bRows } = await pool.query(
      "SELECT id, code FROM bookings WHERE code IN ('GS-1024', 'GS-1025', 'GS-1026') ORDER BY id ASC",
    );
    const idByCode = Object.fromEntries(bRows.map((r) => [r.code, r.id]));
    await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code IN ('GS-1024', 'GS-1025')",
    );
    await pool.query(
      "UPDATE bookings SET status = 'Đã hủy', cancel_reason = 'Cancelled before shoot' WHERE code = 'GS-1026'",
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status) VALUES
         ('job-101', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu'),
         ('job-102', $1, 'u-mai', 'makeup', 'Chưa bắt đầu'),
         ('job-103', $2, 'u-staff3', 'photographer', 'Đang làm'),
         ('job-104', $3, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [idByCode["GS-1024"], idByCode["GS-1025"], idByCode["GS-1026"]],
    );

    // GET /api/bookings scoping
    const linhBookings = await api(linhToken)("/bookings");
    assert.equal(linhBookings.status, 200);
    assert.deepEqual(
      linhBookings.body.bookings.map((b) => b.id),
      ["GS-1024", "GS-1026"],
    );

    const customer2Bookings = await api(customer2Token)("/bookings");
    assert.equal(customer2Bookings.status, 200);
    assert.deepEqual(
      customer2Bookings.body.bookings.map((b) => b.id),
      ["GS-1025"],
    );

    const thaoBookings = await api(thaoToken)("/bookings");
    assert.equal(thaoBookings.status, 200);
    assert.deepEqual(
      thaoBookings.body.bookings.map((b) => b.id),
      ["GS-1024", "GS-1025", "GS-1026"],
    );

    for (const token of [maiToken, tuanToken, staff3Token, superadminToken]) {
      const denied = await api(token)("/bookings");
      assert.equal(denied.status, 403);
      assert.equal(denied.body.error.code, "FORBIDDEN");
    }

    // GET /api/conversations scoping
    const linhConvs = await api(linhToken)("/conversations");
    assert.equal(linhConvs.status, 200);
    assert.ok(linhConvs.body.conversations.length >= 2);
    assert.ok(linhConvs.body.conversations.every((c) => c.customerId === "u-linh"));

    const customer2Convs = await api(customer2Token)("/conversations");
    assert.equal(customer2Convs.status, 200);
    assert.deepEqual(
      customer2Convs.body.conversations.map((c) => c.id),
      ["c-customer2-01"],
    );

    const thaoConvs = await api(thaoToken)("/conversations");
    assert.equal(thaoConvs.status, 200);
    assert.ok(thaoConvs.body.conversations.some((c) => c.id === "c-linh-06"));
    assert.ok(thaoConvs.body.conversations.some((c) => c.id === "c-customer2-01"));

    for (const token of [maiToken, tuanToken, staff3Token, superadminToken]) {
      const denied = await api(token)("/conversations");
      assert.equal(denied.status, 403);
      assert.equal(denied.body.error.code, "FORBIDDEN");
    }

    // GET /api/staff/jobs scoping (excludes other staff jobs and cancelled bookings)
    const tuanJobs = await api(tuanToken)("/staff/jobs");
    assert.equal(tuanJobs.status, 200);
    assert.deepEqual(tuanJobs.body.jobs, [
      {
        id: "job-101",
        bookingId: "GS-1024",
        role: "photographer",
        service: "Gói Tốt nghiệp Premium",
        customerName: "Linh",
        date: "2026-10-24",
        time: "14:00 - 16:00",
        location: "Phòng B",
        status: "Chưa bắt đầu",
        previewsCount: 0,
      },
    ]);

    const maiJobs = await api(maiToken)("/staff/jobs");
    assert.equal(maiJobs.status, 200);
    assert.deepEqual(maiJobs.body.jobs, [
      {
        id: "job-102",
        bookingId: "GS-1024",
        role: "makeup",
        service: "Gói Tốt nghiệp Premium",
        customerName: "Linh",
        date: "2026-10-24",
        time: "13:00 - 14:00",
        location: "Khu trang điểm, tầng 1",
        status: "Chưa bắt đầu",
        previewsCount: 0,
      },
    ]);

    const staff3Jobs = await api(staff3Token)("/staff/jobs");
    assert.equal(staff3Jobs.status, 200);
    assert.deepEqual(
      staff3Jobs.body.jobs.map((j) => j.id),
      ["job-103"],
    );

    for (const token of [linhToken, customer2Token, thaoToken, superadminToken]) {
      const denied = await api(token)("/staff/jobs");
      assert.equal(denied.status, 403);
      assert.equal(denied.body.error.code, "FORBIDDEN");
      assert.equal(denied.body.error.message, "Access denied. Staff role required");
    }
  });

  test("S4 customer2 and unassigned staff3 cannot read GS-1024 or Linh conversation", async (t) => {
    const { api, login } = await startApp(t);
    const [
      thaoToken,
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("mai"),
      login("tuan"),
      login("staff3"),
      login("superadmin"),
    ]);

    await createBookingFromThread(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      photographerId: "u-tuan",
      makeupStaffId: "u-mai",
    });

    const { rows: bookingRows } = await pool.query(
      "SELECT id FROM bookings WHERE code = 'GS-1024'",
    );
    const bookingDbId = bookingRows[0].id;
    await pool.query(
      `INSERT INTO payments (txn_ref, booking_id, kind, amount_vnd, status, processed_at)
       VALUES ('tx-s4-unapplied', $1, 'deposit', 540000, 'paid_unapplied', CURRENT_TIMESTAMP)`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-101', $1, 'u-tuan', 'photographer', 'Hoàn thành')`,
      [bookingDbId],
    );
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ('prev-s4-1', 'job-101', 's4-prev.jpg', 'image/jpeg', 1024)`,
    );

    // Authorized callers can read GS-1024
    for (const token of [linhToken, thaoToken, maiToken, tuanToken]) {
      const okRes = await api(token)("/bookings/GS-1024");
      assert.equal(okRes.status, 200);
      assert.equal(okRes.body.booking.id, "GS-1024");
      assert.equal(okRes.body.booking.previews.length, 1);
    }

    // Unauthorized callers must receive 403 FORBIDDEN
    const customer2Detail = await api(customer2Token)("/bookings/GS-1024");
    assert.equal(customer2Detail.status, 403);
    assert.equal(customer2Detail.body.error.code, "FORBIDDEN");
    assert.equal(
      customer2Detail.body.error.message,
      "Access denied. This booking belongs to another customer",
    );

    const staff3Detail = await api(staff3Token)("/bookings/GS-1024");
    assert.equal(staff3Detail.status, 403);
    assert.equal(staff3Detail.body.error.code, "FORBIDDEN");
    assert.equal(
      staff3Detail.body.error.message,
      "Access denied. You are not assigned to this booking",
    );

    const superadminDetail = await api(superadminToken)("/bookings/GS-1024");
    assert.equal(superadminDetail.status, 403);
    assert.equal(superadminDetail.body.error.code, "FORBIDDEN");

    // Linh's conversation (c-linh-06): positive controls + denials for customer2, staff3, superadmin
    assert.equal((await api(linhToken)("/conversations/c-linh-06")).status, 200);
    assert.equal((await api(thaoToken)("/conversations/c-linh-06")).status, 200);
    assert.equal(
      (
        await api(linhToken)("/conversations/c-linh-06/messages", {
          method: "POST",
          body: { text: "Em gửi tin nhắn hợp lệ." },
        })
      ).status,
      201,
    );

    const { rows: msgCountBefore } = await pool.query(
      "SELECT count(*)::int AS count FROM messages WHERE conversation_id = 'c-linh-06'",
    );

    for (const token of [customer2Token, staff3Token, superadminToken]) {
      const readDenied = await api(token)("/conversations/c-linh-06");
      assert.equal(readDenied.status, 403);
      assert.equal(readDenied.body.error.code, "FORBIDDEN");

      const msgDenied = await api(token)("/conversations/c-linh-06/messages", {
        method: "POST",
        body: { text: "Unauthorized message" },
      });
      assert.equal(msgDenied.status, 403);
      assert.equal(msgDenied.body.error.code, "FORBIDDEN");

      const respondDenied = await api(token)("/conversations/c-linh-06/respond-proposal", {
        method: "POST",
        body: { decision: "decline", proposalId: "prop-none" },
      });
      assert.equal(respondDenied.status, 403);
      assert.equal(respondDenied.body.error.code, "FORBIDDEN");
    }

    const { rows: msgCountAfter } = await pool.query(
      "SELECT count(*)::int AS count FROM messages WHERE conversation_id = 'c-linh-06'",
    );
    assert.equal(msgCountAfter[0].count, msgCountBefore[0].count);
  });

  test("S4 linh and non-admins cannot create, reschedule, cancel a booking, attach final link, or run admin schedule endpoints", async (t) => {
    const { api, login } = await startApp(t);
    const [
      thaoToken,
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("mai"),
      login("tuan"),
      login("staff3"),
      login("superadmin"),
    ]);

    const propRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(propRes.status, 200);
    const acceptRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: propRes.body.proposal.id },
    });
    assert.equal(acceptRes.status, 200);

    // Non-admins cannot create booking (even Linh who owns c-linh-06)
    for (const token of [
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ]) {
      const createDenied = await api(token)("/bookings", {
        method: "POST",
        body: { conversationId: "c-linh-06" },
      });
      assert.equal(createDenied.status, 403);
      assert.equal(createDenied.body.error.code, "FORBIDDEN");
    }
    const { rows: bookingsBeforeCreate } = await pool.query("SELECT id FROM bookings");
    assert.equal(bookingsBeforeCreate.length, 0);

    // Positive control: Admin creates GS-1024
    const createOk = await api(thaoToken)("/bookings", {
      method: "POST",
      body: { conversationId: "c-linh-06" },
    });
    assert.equal(createOk.status, 201);
    assert.equal(createOk.body.booking.id, "GS-1024");

    // Prepare selected photo state so final-link denial checks authorization, not 409
    const { rows: bRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    const bDbId = bRows[0].id;
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-101', $1, 'u-tuan', 'photographer', 'Hoàn thành')`,
      [bDbId],
    );
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes)
       VALUES ('prev-101', 'job-101', 'prev-101.jpg', 'image/jpeg', 1024)`,
    );
    await pool.query(
      "INSERT INTO photo_selections (booking_id, submitted_at) VALUES ($1, CURRENT_TIMESTAMP)",
      [bDbId],
    );
    await pool.query(
      "INSERT INTO selected_photos (booking_id, preview_id) VALUES ($1, 'prev-101')",
      [bDbId],
    );

    // Non-admins (including Linh) cannot reschedule, cancel, attach final link, propose time, or inspect schedule
    for (const token of [
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ]) {
      const rescheduleDenied = await api(token)("/bookings/GS-1024", {
        method: "PATCH",
        body: { date: "2026-10-26", time: "14:00" },
      });
      assert.equal(rescheduleDenied.status, 403);
      assert.equal(rescheduleDenied.body.error.code, "FORBIDDEN");

      const cancelDenied = await api(token)("/bookings/GS-1024", {
        method: "PATCH",
        body: { status: "Đã hủy", cancelReason: "Unauthorized cancel" },
      });
      assert.equal(cancelDenied.status, 403);
      assert.equal(cancelDenied.body.error.code, "FORBIDDEN");

      const finalLinkDenied = await api(token)("/bookings/GS-1024/final-link", {
        method: "POST",
        body: { url: "https://files.gradstudio.test/final/hijack.zip" },
      });
      assert.equal(finalLinkDenied.status, 403);
      assert.equal(finalLinkDenied.body.error.code, "FORBIDDEN");

      const proposeDenied = await api(token)("/conversations/c-customer2-01/propose-time", {
        method: "POST",
        body: { date: "2026-10-25", shoot: "10:00 - 11:00", room: "Phòng A" },
      });
      assert.equal(proposeDenied.status, 403);
      assert.equal(proposeDenied.body.error.code, "FORBIDDEN");

      const scheduleDenied = await api(token)("/schedule?date=2026-10-24");
      assert.equal(scheduleDenied.status, 403);
      assert.equal(scheduleDenied.body.error.code, "FORBIDDEN");

      const clashDenied = await api(token)("/schedule/clash-check", {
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
      assert.equal(clashDenied.status, 403);
      assert.equal(clashDenied.body.error.code, "FORBIDDEN");
    }

    const detailStillUnchanged = await api(thaoToken)("/bookings/GS-1024");
    assert.equal(detailStillUnchanged.status, 200);
    assert.equal(detailStillUnchanged.body.booking.date, "2026-10-24");
    assert.equal(detailStillUnchanged.body.booking.status, "Đã đặt lịch");
    assert.equal(detailStillUnchanged.body.booking.finalLink, null);

    // Positive controls for Admin thao
    assert.equal((await api(thaoToken)("/schedule?date=2026-10-24")).status, 200);
    assert.equal(
      (
        await api(thaoToken)("/schedule/clash-check", {
          method: "POST",
          body: {
            date: "2026-10-26",
            time: "14:00",
            packageId: "pkg-tn-premium",
            makeupArtistId: "u-mai",
            photographerId: "u-tuan",
            roomId: "room-b",
          },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(thaoToken)("/bookings/GS-1024", {
          method: "PATCH",
          body: { date: "2026-10-26", time: "14:00" },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await api(thaoToken)("/bookings/GS-1024/final-link", {
          method: "POST",
          body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
        })
      ).status,
      200,
    );
  });

  test("S4 staff3 and non-assigned users cannot update GS-1024 jobs while assigned staff can", async (t) => {
    const { api, login } = await startApp(t);
    const [
      thaoToken,
      linhToken,
      customer2Token,
      maiToken,
      tuanToken,
      staff3Token,
      superadminToken,
    ] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
      login("mai"),
      login("tuan"),
      login("staff3"),
      login("superadmin"),
    ]);

    await createBookingFromThread(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      photographerId: "u-tuan",
      makeupStaffId: "u-mai",
    });
    await createBookingFromThread(api, thaoToken, customer2Token, "c-customer2-01", {
      date: "2026-10-25",
      makeup: "",
      shoot: "10:00 - 11:00",
      room: "Phòng A",
      photographerId: "u-tuan",
    });

    const { rows: bRows } = await pool.query(
      "SELECT id, code FROM bookings WHERE code IN ('GS-1024', 'GS-1025') ORDER BY id ASC",
    );
    const idByCode = Object.fromEntries(bRows.map((r) => [r.code, r.id]));
    await pool.query("UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024'");
    await pool.query(
      "UPDATE bookings SET status = 'Đã hủy', cancel_reason = 'Cancelled' WHERE code = 'GS-1025'",
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status) VALUES
         ('job-101', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu'),
         ('job-102', $1, 'u-mai', 'makeup', 'Chưa bắt đầu'),
         ('job-103', $2, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [idByCode["GS-1024"], idByCode["GS-1025"]],
    );

    // Unassigned staff3 cannot update GS-1024 job (ownership checked even if body is invalid)
    for (const body of [{ status: "Đang làm" }, { status: "invalid_status" }]) {
      const staff3Res = await api(staff3Token)("/staff/jobs/job-101", { method: "PATCH", body });
      assert.equal(staff3Res.status, 403);
      assert.equal(staff3Res.body.error.code, "FORBIDDEN");
      assert.equal(
        staff3Res.body.error.message,
        "Access denied. This job is assigned to another staff member",
      );
    }

    // Assigned to booking (mai) still cannot update tuan's job, and tuan cannot update mai's job
    const maiOnTuanJob = await api(maiToken)("/staff/jobs/job-101", {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(maiOnTuanJob.status, 403);
    assert.equal(maiOnTuanJob.body.error.code, "FORBIDDEN");
    assert.equal(
      maiOnTuanJob.body.error.message,
      "Access denied. This job is assigned to another staff member",
    );

    const tuanOnMaiJob = await api(tuanToken)("/staff/jobs/job-102", {
      method: "PATCH",
      body: { status: "Hoàn thành" },
    });
    assert.equal(tuanOnMaiJob.status, 403);
    assert.equal(tuanOnMaiJob.body.error.code, "FORBIDDEN");

    // Non-staff roles get 403 Staff role required
    for (const token of [linhToken, customer2Token, thaoToken, superadminToken]) {
      const nonStaffRes = await api(token)("/staff/jobs/job-101", {
        method: "PATCH",
        body: { status: "Đang làm" },
      });
      assert.equal(nonStaffRes.status, 403);
      assert.equal(nonStaffRes.body.error.code, "FORBIDDEN");
      assert.equal(nonStaffRes.body.error.message, "Access denied. Staff role required");
    }

    // DB unchanged before assigned staff updates
    const { rows: beforeJob } = await pool.query(
      "SELECT status FROM staff_jobs WHERE id = 'job-101'",
    );
    assert.equal(beforeJob[0].status, "Chưa bắt đầu");

    // Assigned staff (tuan) updates own job
    const invalidStatusRes = await api(tuanToken)("/staff/jobs/job-101", {
      method: "PATCH",
      body: { status: "invalid_status" },
    });
    assert.equal(invalidStatusRes.status, 400);
    assert.equal(invalidStatusRes.body.error.code, "BAD_REQUEST");
    assert.equal(invalidStatusRes.body.error.message, "Invalid job status");
    assert.equal(
      invalidStatusRes.body.error.fields.status,
      "Status must be one of: Chưa bắt đầu, Đang làm, Hoàn thành",
    );

    const notFoundRes = await api(tuanToken)("/staff/jobs/job-999", {
      method: "PATCH",
      body: { status: "Hoàn thành" },
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");
    assert.equal(notFoundRes.body.error.message, "Job job-999 not found");

    const cancelledJobRes = await api(tuanToken)("/staff/jobs/job-103", {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(cancelledJobRes.status, 409);
    assert.equal(cancelledJobRes.body.error.code, "CONFLICT");

    const startRes = await api(tuanToken)("/staff/jobs/job-101", {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.job.id, "job-101");
    assert.equal(startRes.body.job.bookingId, "GS-1024");
    assert.equal(startRes.body.job.status, "Đang làm");
    assert.ok(Number.isFinite(Date.parse(startRes.body.job.updatedAt)));

    const finishRes = await api(tuanToken)("/staff/jobs/job-101", {
      method: "PATCH",
      body: { status: "Hoàn thành" },
    });
    assert.equal(finishRes.status, 200);
    assert.equal(finishRes.body.job.status, "Hoàn thành");
  });

  test("S4 admin thao and non-superadmins cannot access superadmin account or settings endpoints", async (t) => {
    const { api, login } = await startApp(t);
    const [superadminToken, thaoToken, linhToken, staff3Token] = await Promise.all([
      login("superadmin"),
      login("thao"),
      login("linh"),
      login("staff3"),
    ]);

    for (const token of [thaoToken, linhToken, staff3Token]) {
      assert.equal((await api(token)("/admin/accounts")).status, 403);
      assert.equal(
        (
          await api(token)("/admin/accounts", {
            method: "POST",
            body: { name: "Rogue Admin", email: "rogue@gradstudio.test", password: "password123" },
          })
        ).status,
        403,
      );
      assert.equal((await api(token)("/admin/settings")).status, 403);
      assert.equal(
        (
          await api(token)("/admin/settings", {
            method: "PUT",
            body: { openingHours: "09:00 - 17:00", reminderHoursBefore: 12 },
          })
        ).status,
        403,
      );
    }

    // Verify DB unchanged by denied attempts, then positive controls succeed for superadmin
    const accountsRes = await api(superadminToken)("/admin/accounts");
    assert.equal(accountsRes.status, 200);
    assert.equal(accountsRes.body.accounts.length, 1);

    const settingsRes = await api(superadminToken)("/admin/settings");
    assert.equal(settingsRes.status, 200);
    assert.deepEqual(settingsRes.body.settings, {
      openingHours: "08:00 - 19:00",
      reminderHoursBefore: 24,
    });
  });

  test("S4 handles SQL-shaped ids, malformed job payloads, __proto__ key, missing resources 404, and yearbook job metadata", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, customer2Token, staff3Token, tuanToken] = await Promise.all([
      login("thao"),
      login("customer2"),
      login("staff3"),
      login("tuan"),
    ]);

    const convRes = await api(customer2Token)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-ky-yeu",
        preferredDate: "2026-10-25",
        preferredTime: "09:00",
        participantCount: 15,
        message: "Lớp em đặt chụp kỷ yếu.",
      },
    });
    assert.equal(convRes.status, 201);

    const yearbookBooking = await createBookingFromThread(
      api,
      thaoToken,
      customer2Token,
      convRes.body.conversation.id,
      {
        date: "2026-10-25",
        makeup: null,
        shoot: "09:00 - 12:00",
        room: null,
        photographerId: "u-tuan",
      },
    );
    assert.equal(yearbookBooking.id, "GS-1024");

    const { rows: bRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-ky-1', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [bRows[0].id],
    );
    await pool.query(
      `INSERT INTO previews (id, job_id, storage_name, content_type, size_bytes) VALUES
         ('prev-ky-1', 'job-ky-1', 'ky-1.jpg', 'image/jpeg', 1024),
         ('prev-ky-2', 'job-ky-1', 'ky-2.jpg', 'image/jpeg', 2048)`,
    );

    // Off-site yearbook job shows 'Tại chỗ' and accurate previewsCount
    const tuanList = await api(tuanToken)("/staff/jobs");
    assert.equal(tuanList.status, 200);
    assert.deepEqual(tuanList.body.jobs, [
      {
        id: "job-ky-1",
        bookingId: "GS-1024",
        role: "photographer",
        service: "Gói Kỷ yếu Lớp",
        customerName: "Customer 2",
        date: "2026-10-25",
        time: "09:00 - 12:00",
        location: "Tại chỗ",
        status: "Chưa bắt đầu",
        previewsCount: 2,
      },
    ]);

    // Malformed JSON and unknown / __proto__ fields on PATCH /api/staff/jobs/:id -> 400
    const malformedJobRes = await api(tuanToken)("/staff/jobs/job-ky-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json",
    });
    assert.equal(malformedJobRes.status, 400);
    assert.equal(malformedJobRes.body.error.code, "BAD_REQUEST");

    const protoJobRes = await api(tuanToken)("/staff/jobs/job-ky-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: '{"status":"Đang làm","__proto__":"pollute"}',
    });
    assert.equal(protoJobRes.status, 400);
    assert.equal(protoJobRes.body.error.code, "BAD_REQUEST");

    const unknownFieldJobRes = await api(tuanToken)("/staff/jobs/job-ky-1", {
      method: "PATCH",
      body: { status: "Đang làm", extra: "ignore-not-allowed" },
    });
    assert.equal(unknownFieldJobRes.status, 400);
    assert.equal(unknownFieldJobRes.body.error.code, "BAD_REQUEST");

    // SQL-shaped IDs and unknown resource IDs return 404, never 500 or cross-tenant leakage
    for (const injection of ["' OR '1'='1", "'; DROP TABLE users; --"]) {
      const encoded = encodeURIComponent(injection);
      const jobSqliRes = await api(tuanToken)(`/staff/jobs/${encoded}`, {
        method: "PATCH",
        body: { status: "Đang làm" },
      });
      assert.equal(jobSqliRes.status, 404);
      assert.equal(jobSqliRes.body.error.code, "NOT_FOUND");

      const bookingSqliRes = await api(staff3Token)(`/bookings/${encoded}`);
      assert.equal(bookingSqliRes.status, 404);
      assert.equal(bookingSqliRes.body.error.code, "NOT_FOUND");

      const convSqliRes = await api(customer2Token)(`/conversations/${encoded}`);
      assert.equal(convSqliRes.status, 404);
      assert.equal(convSqliRes.body.error.code, "NOT_FOUND");
    }

    assert.equal((await api(staff3Token)("/bookings/GS-9999")).status, 404);
    assert.equal((await api(customer2Token)("/conversations/c-999")).status, 404);

    // Positive control still succeeds after probes
    const okRes = await api(tuanToken)("/staff/jobs/job-ky-1", {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.job.status, "Đang làm");
  });

  test("S4 NUL byte (%00) in :id parameters answers 404 NOT_FOUND instead of 500 across jobs, bookings, and conversations", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, tuanToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("tuan"),
    ]);

    const gs1024 = await createBookingFromThread(api, thaoToken, linhToken, "c-linh-06", {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
    });
    assert.equal(gs1024.id, "GS-1024");

    const { rows: bRows } = await pool.query(
      "UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024' RETURNING id",
    );
    await pool.query(
      `INSERT INTO staff_jobs (id, booking_id, staff_id, kind, status)
       VALUES ('job-101', $1, 'u-tuan', 'photographer', 'Chưa bắt đầu')`,
      [bRows[0].id],
    );

    const jobNulRes = await api(tuanToken)("/staff/jobs/job-101%00", {
      method: "PATCH",
      body: { status: "Đang làm" },
    });
    assert.equal(jobNulRes.status, 404);
    assert.equal(jobNulRes.body.error.code, "NOT_FOUND");

    const bookingGetNulRes = await api(thaoToken)("/bookings/GS-1024%00");
    assert.equal(bookingGetNulRes.status, 404);
    assert.equal(bookingGetNulRes.body.error.code, "NOT_FOUND");

    const bookingPatchNulRes = await api(thaoToken)("/bookings/GS-1024%00", {
      method: "PATCH",
      body: { date: "2026-10-26", time: "14:00" },
    });
    assert.equal(bookingPatchNulRes.status, 404);
    assert.equal(bookingPatchNulRes.body.error.code, "NOT_FOUND");

    const finalLinkNulRes = await api(thaoToken)("/bookings/GS-1024%00/final-link", {
      method: "POST",
      body: { url: "https://files.gradstudio.test/final/GS-1024.zip" },
    });
    assert.equal(finalLinkNulRes.status, 404);
    assert.equal(finalLinkNulRes.body.error.code, "NOT_FOUND");

    const convGetNulRes = await api(linhToken)("/conversations/c-linh-06%00");
    assert.equal(convGetNulRes.status, 404);
    assert.equal(convGetNulRes.body.error.code, "NOT_FOUND");

    const convMsgNulRes = await api(linhToken)("/conversations/c-linh-06%00/messages", {
      method: "POST",
      body: { text: "Hello" },
    });
    assert.equal(convMsgNulRes.status, 404);
    assert.equal(convMsgNulRes.body.error.code, "NOT_FOUND");

    // Positive controls on valid IDs succeed
    assert.equal((await api(thaoToken)("/bookings/GS-1024")).status, 200);
    assert.equal((await api(linhToken)("/conversations/c-linh-06")).status, 200);
    assert.equal(
      (
        await api(tuanToken)("/staff/jobs/job-101", {
          method: "PATCH",
          body: { status: "Đang làm" },
        })
      ).status,
      200,
    );
  });
});
