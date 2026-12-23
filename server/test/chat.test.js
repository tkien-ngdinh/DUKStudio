"use strict";

const assert = require("node:assert/strict");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

describe("Chat and Conversation API (/api/conversations)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("GET /api/conversations enforces role access, ownership, and status filtering", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, maiToken] = await Promise.all([
      login("thao"),
      login("linh"),
      login("mai"),
    ]);

    const unauthRes = await api()("/conversations");
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, "UNAUTHORIZED");

    const staffRes = await api(maiToken)("/conversations");
    assert.equal(staffRes.status, 403);
    assert.equal(staffRes.body.error.code, "FORBIDDEN");

    const adminRes = await api(thaoToken)("/conversations");
    assert.equal(adminRes.status, 200);
    assert.ok(Array.isArray(adminRes.body.conversations));
    const adminIds = adminRes.body.conversations.map((c) => c.id);
    assert.ok(adminIds.includes("c-linh-06"));
    assert.ok(adminIds.includes("c-customer2-01"));

    const filteredRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent("Chưa trả lời")}`,
    );
    assert.equal(filteredRes.status, 200);
    assert.ok(filteredRes.body.conversations.length >= 1);
    for (const conv of filteredRes.body.conversations) {
      assert.equal(conv.status, "Chưa trả lời");
    }

    const linhRes = await api(linhToken)("/conversations");
    assert.equal(linhRes.status, 200);
    assert.ok(Array.isArray(linhRes.body.conversations));
    assert.ok(linhRes.body.conversations.length >= 1);
    for (const conv of linhRes.body.conversations) {
      assert.equal(conv.customerId, "u-linh");
    }

    const injectionRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent("' OR '1'='1")}`,
    );
    assert.notEqual(injectionRes.status, 500);
    assert.ok(
      injectionRes.status === 400 ||
        (injectionRes.status === 200 &&
          Array.isArray(injectionRes.body.conversations) &&
          injectionRes.body.conversations.length === 0),
    );
    if (injectionRes.status === 400) {
      assert.equal(injectionRes.body.error.code, "BAD_REQUEST");
    }
  });

  test("GET /api/conversations/:id allows owner and admin, denies other customers, and 404s on unknown id", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    const ownerRes = await api(linhToken)("/conversations/c-linh-06");
    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.body.conversation.id, "c-linh-06");
    assert.equal(ownerRes.body.conversation.customerId, "u-linh");
    assert.ok(Array.isArray(ownerRes.body.conversation.messages));
    assert.ok(ownerRes.body.conversation.messages.length >= 2);
    if (ownerRes.body.conversation.proposals !== undefined) {
      assert.ok(Array.isArray(ownerRes.body.conversation.proposals));
    }

    const adminRes = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.conversation.id, "c-linh-06");
    assert.ok(Array.isArray(adminRes.body.conversation.messages));

    const otherCustomerRes = await api(customer2Token)("/conversations/c-linh-06");
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");

    const notFoundRes = await api(thaoToken)("/conversations/c-999");
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");
  });

  test("POST /api/conversations creates or reuses inquiry for customer, validates fields, and rejects non-customers", async (t) => {
    const { api, login } = await startApp(t);
    const [linhToken, thaoToken, maiToken] = await Promise.all([
      login("linh"),
      login("thao"),
      login("mai"),
    ]);

    const validPayload = {
      packageId: "pkg-tn-premium",
      preferredDate: "2026-10-24",
      preferredTime: "09:00",
      extras: ["ex-makeup"],
      message: "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?",
      notes: "Cần hỗ trợ 1 bộ áo cử nhân",
    };

    const invalidRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: { packageId: "", preferredDate: "", message: "" },
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, "BAD_REQUEST");
    assert.ok(invalidRes.body.error.fields);
    assert.ok(invalidRes.body.error.fields.packageId);
    assert.ok(invalidRes.body.error.fields.preferredDate);
    assert.ok(invalidRes.body.error.fields.message);

    const adminDeniedRes = await api(thaoToken)("/conversations", {
      method: "POST",
      body: validPayload,
    });
    assert.equal(adminDeniedRes.status, 403);
    assert.equal(adminDeniedRes.body.error.code, "FORBIDDEN");

    const staffDeniedRes = await api(maiToken)("/conversations", {
      method: "POST",
      body: validPayload,
    });
    assert.equal(staffDeniedRes.status, 403);
    assert.equal(staffDeniedRes.body.error.code, "FORBIDDEN");

    const createdRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: validPayload,
    });
    assert.ok(createdRes.status === 201 || createdRes.status === 200);
    assert.equal(createdRes.body.conversation.customerId, "u-linh");
    assert.equal(createdRes.body.conversation.status, "Chưa trả lời");
    assert.ok(Array.isArray(createdRes.body.conversation.messages));
    assert.ok(createdRes.body.conversation.messages.length >= 1);
  });

  test("POST /api/conversations/:id/messages appends messages, advances status on admin reply, and enforces ownership/validation", async (t) => {
    const { api, login } = await startApp(t);
    const [linhToken, customer2Token, thaoToken] = await Promise.all([
      login("linh"),
      login("customer2"),
      login("thao"),
    ]);

    const emptyRes = await api(linhToken)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "" },
    });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, "BAD_REQUEST");
    assert.ok(emptyRes.body.error.fields.text);

    const otherCustomerRes = await api(customer2Token)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "Unauthorized message attempt" },
    });
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");

    const customerMsgRes = await api(linhToken)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "Dạ em chọn ảnh trong thời hạn bao lâu ạ?" },
    });
    assert.ok(customerMsgRes.status === 201 || customerMsgRes.status === 200);
    assert.equal(customerMsgRes.body.message.sender, "customer");
    assert.equal(customerMsgRes.body.message.text, "Dạ em chọn ảnh trong thời hạn bao lâu ạ?");

    const adminReplyRes = await api(thaoToken)("/conversations/c-customer2-01/messages", {
      method: "POST",
      body: { text: "Dạ studio còn lịch sáng 25/10 ạ." },
    });
    assert.ok(adminReplyRes.status === 201 || adminReplyRes.status === 200);
    assert.equal(adminReplyRes.body.message.sender, "admin");

    const updatedConvRes = await api(thaoToken)("/conversations/c-customer2-01");
    assert.equal(updatedConvRes.status, 200);
    assert.equal(updatedConvRes.body.conversation.status, "Đang tư vấn");
  });

  test("POST /api/conversations/:id/propose-time creates proposal, replaces prior pending proposal, and enforces admin/validation/404", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    const validProposal = {
      date: "2026-10-24",
      makeup: "13:00 - 14:00",
      shoot: "14:00 - 16:00",
      room: "Phòng B",
      text: "Studio đề xuất lịch chụp 14:00 ngày 24/10 tại Phòng B nhé!",
    };

    const nonAdminRes = await api(linhToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: validProposal,
    });
    assert.equal(nonAdminRes.status, 403);
    assert.equal(nonAdminRes.body.error.code, "FORBIDDEN");

    const invalidRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: { date: "", makeup: "", shoot: "", room: "" },
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, "BAD_REQUEST");
    assert.ok(invalidRes.body.error.fields.date);
    assert.ok(invalidRes.body.error.fields.makeup);
    assert.ok(invalidRes.body.error.fields.shoot);
    assert.ok(invalidRes.body.error.fields.room);

    const notFoundRes = await api(thaoToken)("/conversations/c-999/propose-time", {
      method: "POST",
      body: validProposal,
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, "NOT_FOUND");

    const firstRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: validProposal,
    });
    assert.equal(firstRes.status, 200);
    assert.equal(typeof firstRes.body.proposal.id, "string");
    assert.ok(firstRes.body.proposal.id.length > 0);
    assert.equal(firstRes.body.proposal.status, "pending");
    assert.equal(firstRes.body.proposal.room, "Phòng B");
    assert.equal(firstRes.body.message.proposal.id, firstRes.body.proposal.id);

    const secondRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-25",
        makeup: "14:00 - 15:00",
        shoot: "15:00 - 17:00",
        room: "Phòng B",
        text: "Studio cập nhật lịch ngày 25/10.",
      },
    });
    assert.equal(secondRes.status, 200);
    assert.notEqual(secondRes.body.proposal.id, firstRes.body.proposal.id);
    assert.equal(secondRes.body.proposal.status, "pending");

    const detailRes = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(detailRes.status, 200);
    const firstMsgWithProposal = detailRes.body.conversation.messages.find(
      (m) => m.proposal && m.proposal.id === firstRes.body.proposal.id,
    );
    assert.ok(firstMsgWithProposal);
    assert.equal(firstMsgWithProposal.proposal.status, "replaced");
  });

  test("POST /api/conversations/:id/respond-proposal handles accept, decline, stale 409, validation 400, and ownership 403", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login("thao"),
      login("linh"),
      login("customer2"),
    ]);

    const prop1Res = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(prop1Res.status, 200);
    const prop1Id = prop1Res.body.proposal.id;

    const missingProposalIdRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept" },
    });
    assert.equal(missingProposalIdRes.status, 400);
    assert.equal(missingProposalIdRes.body.error.code, "BAD_REQUEST");
    assert.ok(missingProposalIdRes.body.error.fields.proposalId);

    const invalidDecisionRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "invalid_choice", proposalId: prop1Id },
    });
    assert.equal(invalidDecisionRes.status, 400);
    assert.equal(invalidDecisionRes.body.error.code, "BAD_REQUEST");
    assert.ok(invalidDecisionRes.body.error.fields.decision);

    const otherCustomerRes = await api(customer2Token)(
      "/conversations/c-linh-06/respond-proposal",
      {
        method: "POST",
        body: { decision: "accept", proposalId: prop1Id },
      },
    );
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, "FORBIDDEN");

    const declineRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "decline", proposalId: prop1Id },
    });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.body.status, "Đang tư vấn");
    assert.equal(declineRes.body.proposal.id, prop1Id);
    assert.equal(declineRes.body.proposal.status, "declined");

    const prop2Res = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-25",
        makeup: "14:00 - 15:00",
        shoot: "15:00 - 17:00",
        room: "Phòng B",
      },
    });
    assert.equal(prop2Res.status, 200);
    const prop2Id = prop2Res.body.proposal.id;

    const prop3Res = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "15:00 - 16:00",
        shoot: "16:00 - 18:00",
        room: "Phòng B",
      },
    });
    assert.equal(prop3Res.status, 200);
    const prop3Id = prop3Res.body.proposal.id;

    const staleRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: prop2Id },
    });
    assert.equal(staleRes.status, 409);
    assert.equal(staleRes.body.error.code, "CONFLICT");

    const acceptRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: prop3Id },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.status, "Đã chốt lịch");
    assert.equal(acceptRes.body.proposal.id, prop3Id);
    assert.equal(acceptRes.body.proposal.status, "agreed");
  });

  test("GET /api/conversations and GET /api/conversations/:id return public booking code in bookingId", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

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

    const { rows } = await pool.query(
      `INSERT INTO bookings (
         conversation_id, proposal_id, customer_id, package_id,
         shoot_date, shoot_start, shoot_end, photographer_id,
         makeup_start, makeup_end, makeup_staff_id, room_id,
         total_vnd, deposit_vnd, remaining_vnd, max_select
       ) VALUES (
         'c-linh-06', $1, 'u-linh', 'pkg-tn-premium',
         '2026-10-24', '14:00', '16:00', 'u-tuan',
         '13:00', '14:00', 'u-mai', 'room-b',
         1800000, 540000, 1260000, 30
       ) RETURNING code`,
      [propRes.body.proposal.id],
    );
    const expectedCode = rows[0].code;
    assert.equal(expectedCode, "GS-1024");

    const detailRes = await api(linhToken)("/conversations/c-linh-06");
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.conversation.bookingId, expectedCode);

    const listRes = await api(thaoToken)("/conversations");
    assert.equal(listRes.status, 200);
    const linhConv = listRes.body.conversations.find((c) => c.id === "c-linh-06");
    assert.ok(linhConv);
    assert.equal(linhConv.bookingId, expectedCode);
  });

  test("POST /api/conversations/:id/messages starts a new conversation when customer messages a completed thread", async (t) => {
    const { api, login } = await startApp(t);
    const linhToken = await login("linh");

    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-linh-06'");
    const beforeDetail = await api(linhToken)("/conversations/c-linh-06");
    assert.equal(beforeDetail.status, 200);
    const beforeCount = beforeDetail.body.conversation.messages.length;

    const msgRes = await api(linhToken)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "Em muốn đặt thêm một buổi chụp mới ạ." },
    });
    assert.equal(msgRes.status, 201);
    assert.equal(msgRes.body.message, undefined);
    assert.ok(msgRes.body.conversation);
    assert.notEqual(msgRes.body.conversation.id, "c-linh-06");
    assert.equal(msgRes.body.conversation.status, "Chưa trả lời");
    assert.equal(msgRes.body.conversation.customerId, "u-linh");
    assert.equal(msgRes.body.conversation.messages.length, 1);
    assert.equal(
      msgRes.body.conversation.messages[0].text,
      "Em muốn đặt thêm một buổi chụp mới ạ.",
    );

    const afterDetail = await api(linhToken)("/conversations/c-linh-06");
    assert.equal(afterDetail.status, 200);
    assert.equal(afterDetail.body.conversation.status, "Hoàn thành");
    assert.equal(afterDetail.body.conversation.messages.length, beforeCount);
  });

  test("GET /api/conversations/:id preserves append order for messages and proposals under tied APP_NOW timestamps", async (t) => {
    const { api, login } = await startApp(t);
    const [linhToken, thaoToken] = await Promise.all([login("linh"), login("thao")]);

    for (let i = 1; i <= 30; i += 1) {
      const res = await api(linhToken)("/conversations/c-linh-06/messages", {
        method: "POST",
        body: { text: `Ordered message #${i}` },
      });
      assert.equal(res.status, 201);
    }

    const p1 = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-25",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
        text: "First tied proposal",
      },
    });
    assert.equal(p1.status, 200);

    const p2 = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "14:00 - 15:00",
        shoot: "15:00 - 17:00",
        room: "Phòng B",
        text: "Second tied proposal",
      },
    });
    assert.equal(p2.status, 200);

    const detailRes = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(detailRes.status, 200);
    const numberedTexts = detailRes.body.conversation.messages
      .filter((m) => m.text.startsWith("Ordered message #"))
      .map((m) => m.text);
    assert.deepEqual(
      numberedTexts,
      Array.from({ length: 30 }, (_, idx) => `Ordered message #${idx + 1}`),
    );

    const proposalMsgs = detailRes.body.conversation.messages.filter((m) => m.proposal);
    assert.equal(proposalMsgs.length, 2);
    assert.equal(proposalMsgs[0].proposal.id, p1.body.proposal.id);
    assert.equal(proposalMsgs[0].proposal.status, "replaced");
    assert.equal(proposalMsgs[1].proposal.id, p2.body.proposal.id);
    assert.equal(proposalMsgs[1].proposal.status, "pending");
  });

  test("R2 POST /api/conversations/:id/propose-time rejects booked or completed conversations with 409", async (t) => {
    const { api, login } = await startApp(t);
    const thaoToken = await login("thao");

    const okProp = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(okProp.status, 200);

    await pool.query(
      `INSERT INTO bookings (
         conversation_id, proposal_id, customer_id, package_id,
         shoot_date, shoot_start, shoot_end, photographer_id,
         makeup_start, makeup_end, makeup_staff_id, room_id,
         status, total_vnd, deposit_vnd, remaining_vnd, max_select
       ) VALUES (
         'c-linh-06', $1, 'u-linh', 'pkg-tn-premium',
         '2026-10-24', '14:00', '16:00', 'u-tuan',
         '13:00', '14:00', 'u-mai', 'room-b',
         'Hoàn thành', 1800000, 540000, 1260000, 30
       )`,
      [okProp.body.proposal.id],
    );
    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-linh-06'");

    const beforeDetail = await api(thaoToken)("/conversations/c-linh-06");
    const beforeMsgCount = beforeDetail.body.conversation.messages.length;

    const blockedRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-28",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(blockedRes.status, 409);
    assert.equal(blockedRes.body.error.code, "CONFLICT");

    const afterDetail = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(afterDetail.body.conversation.status, "Hoàn thành");
    assert.equal(afterDetail.body.conversation.bookingId, "GS-1024");
    assert.equal(afterDetail.body.conversation.messages.length, beforeMsgCount);
  });

  test("R2 POST /api/conversations/:id/propose-time supersedes agreed and declined proposals to replaced", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    const p1 = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(p1.status, 200);
    const agreed = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: p1.body.proposal.id },
    });
    assert.equal(agreed.status, 200);

    const p2 = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-25",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(p2.status, 200);
    const declined = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "decline", proposalId: p2.body.proposal.id },
    });
    assert.equal(declined.status, 200);

    const p3 = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(p3.status, 200);

    const detail = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(detail.status, 200);
    assert.deepEqual(
      detail.body.conversation.proposals.map((p) => p.status),
      ["replaced", "replaced", "pending"],
    );
  });

  test("POST /api/conversations rejects out-of-range participantCount with 400 instead of 500", async (t) => {
    const { api, login } = await startApp(t);
    const linhToken = await login("linh");

    const overflowRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-24",
        message: "Checking overflow participantCount",
        participantCount: 2147483648,
      },
    });
    assert.equal(overflowRes.status, 400);
    assert.equal(overflowRes.body.error.code, "BAD_REQUEST");
    assert.ok(overflowRes.body.error.fields.participantCount);

    const validRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-24",
        message: "Valid participant count",
        participantCount: 4,
      },
    });
    assert.equal(validRes.status, 201);
    assert.equal(validRes.body.conversation.request.participantCount, 4);
  });

  test("GET /api/conversations rejects repeated or empty status query parameters with 400", async (t) => {
    const { api, login } = await startApp(t);
    const thaoToken = await login("thao");

    const repeatedRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent("Chưa trả lời")}&status=${encodeURIComponent("Đang tư vấn")}`,
    );
    assert.equal(repeatedRes.status, 400);
    assert.equal(repeatedRes.body.error.code, "BAD_REQUEST");
    assert.ok(repeatedRes.body.error.fields.status);

    const emptyRes = await api(thaoToken)("/conversations?status=");
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, "BAD_REQUEST");
    assert.ok(emptyRes.body.error.fields.status);

    const validRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent("Đang tư vấn")}`,
    );
    assert.equal(validRes.status, 200);
    assert.ok(validRes.body.conversations.length >= 1);
  });

  test("POST /api/conversations/:id/messages on completed thread creates question-only conversation with request null", async (t) => {
    const { api, login } = await startApp(t);
    const linhToken = await login("linh");

    await pool.query(
      "UPDATE conversations SET status = 'Hoàn thành', participant_count = 12, notes = 'Old booking notes' WHERE id = 'c-linh-06'",
    );

    const msgRes = await api(linhToken)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "Em có một câu hỏi nhỏ sau buổi chụp ạ." },
    });
    assert.equal(msgRes.status, 201);
    assert.equal(msgRes.body.conversation.request, null);

    const reloadRes = await api(linhToken)(`/conversations/${msgRes.body.conversation.id}`);
    assert.equal(reloadRes.status, 200);
    assert.equal(reloadRes.body.conversation.request, null);
    assert.equal(reloadRes.body.conversation.status, "Chưa trả lời");
  });

  test("POST /api/conversations/:id/propose-time allows empty makeup/room for portrait and off-site yearbook while requiring them for Premium", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    // Portrait package (c-customer2-01 uses pkg-chan-dung: no make-up, Phòng A)
    const portraitRes = await api(thaoToken)("/conversations/c-customer2-01/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-25",
        makeup: "",
        shoot: "10:00 - 11:00",
        room: "Phòng A",
      },
    });
    assert.equal(portraitRes.status, 200);
    assert.equal(portraitRes.body.proposal.makeup, null);
    assert.equal(portraitRes.body.proposal.room, "Phòng A");

    // Off-site yearbook package (pkg-ky-yeu: no make-up, no room)
    const yearbookConv = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-ky-yeu",
        preferredDate: "2026-10-26",
        participantCount: 20,
        message: "Lớp em muốn chụp kỷ yếu tại trường ngày 26/10.",
      },
    });
    assert.equal(yearbookConv.status, 201);

    const yearbookRes = await api(thaoToken)(
      `/conversations/${yearbookConv.body.conversation.id}/propose-time`,
      {
        method: "POST",
        body: {
          date: "2026-10-26",
          makeup: "",
          shoot: "08:00 - 11:00",
          room: "",
        },
      },
    );
    assert.equal(yearbookRes.status, 200);
    assert.equal(yearbookRes.body.proposal.makeup, null);
    assert.equal(yearbookRes.body.proposal.room, null);

    // Premium package still requires both makeup and room
    await pool.query(
      "UPDATE conversations SET package_id = 'pkg-tn-premium' WHERE id = 'c-linh-06'",
    );
    const premiumMissing = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: { date: "2026-10-24", makeup: "", shoot: "14:00 - 16:00", room: "" },
    });
    assert.equal(premiumMissing.status, 400);
    assert.ok(premiumMissing.body.error.fields.makeup);
    assert.ok(premiumMissing.body.error.fields.room);
  });

  test("R2 POST /api/conversations/:id/propose-time persists selected photographerId and makeupStaffId through acceptance", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    const invalidStaff = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
        photographerId: "u-mai",
        makeupStaffId: "u-tuan",
      },
    });
    assert.equal(invalidStaff.status, 400);
    assert.ok(invalidStaff.body.error.fields.photographerId);

    const propRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-24",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
        photographerId: "u-tuan",
        makeupStaffId: "u-mai",
      },
    });
    assert.equal(propRes.status, 200);
    assert.equal(propRes.body.proposal.photographerId, "u-tuan");
    assert.equal(propRes.body.proposal.makeupStaffId, "u-mai");

    const acceptRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: propRes.body.proposal.id },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.proposal.photographerId, "u-tuan");
    assert.equal(acceptRes.body.proposal.makeupStaffId, "u-mai");

    const { rows } = await pool.query(
      "SELECT photographer_id, makeup_staff_id, status FROM proposals WHERE id = $1",
      [propRes.body.proposal.id],
    );
    assert.equal(rows[0].photographer_id, "u-tuan");
    assert.equal(rows[0].makeup_staff_id, "u-mai");
    assert.equal(rows[0].status, "agreed");
  });

  test("R2 POST /api/conversations/:id/propose-time rejects question-only conversation without booking request", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-linh-06'");
    const followUp = await api(linhToken)("/conversations/c-linh-06/messages", {
      method: "POST",
      body: { text: "Em chỉ muốn hỏi thêm về quy trình nhận ảnh ạ." },
    });
    assert.equal(followUp.status, 201);
    const questionConvId = followUp.body.conversation.id;
    assert.equal(followUp.body.conversation.request, null);

    const blockedProposal = await api(thaoToken)(`/conversations/${questionConvId}/propose-time`, {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "",
        shoot: "10:00 - 11:00",
        room: "",
      },
    });
    assert.equal(blockedProposal.status, 409);
    assert.equal(blockedProposal.body.error.code, "CONFLICT");

    const afterBlocked = await api(thaoToken)(`/conversations/${questionConvId}`);
    assert.equal(afterBlocked.status, 200);
    assert.equal(afterBlocked.body.conversation.status, "Chưa trả lời");
    assert.equal(afterBlocked.body.conversation.request, null);
    assert.equal(afterBlocked.body.conversation.proposals.length, 0);

    // Once the customer submits a formal inquiry on that thread, proposing succeeds
    const inquiryRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-premium",
        preferredDate: "2026-10-27",
        message: "Em muốn đặt gói Premium ngày 27/10 ạ.",
      },
    });
    assert.equal(inquiryRes.status, 201);
    assert.equal(inquiryRes.body.conversation.id, questionConvId);

    const allowedProposal = await api(thaoToken)(`/conversations/${questionConvId}/propose-time`, {
      method: "POST",
      body: {
        date: "2026-10-27",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(allowedProposal.status, 200);
  });

  test("R2 POST /api/conversations supersedes prior agreed proposal when reusing a thread with a new inquiry", async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login("thao"), login("linh")]);

    const propRes = await api(thaoToken)("/conversations/c-linh-06/propose-time", {
      method: "POST",
      body: {
        date: "2026-10-26",
        makeup: "13:00 - 14:00",
        shoot: "14:00 - 16:00",
        room: "Phòng B",
      },
    });
    assert.equal(propRes.status, 200);
    const oldProposalId = propRes.body.proposal.id;

    const acceptRes = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: oldProposalId },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.status, "Đã chốt lịch");

    const newInquiryRes = await api(linhToken)("/conversations", {
      method: "POST",
      body: {
        packageId: "pkg-tn-nhom",
        preferredDate: "2026-10-27",
        preferredTime: "10:00",
        message: "Em đổi sang gói nhóm ngày 27/10 ạ.",
      },
    });
    assert.equal(newInquiryRes.status, 201);
    assert.equal(newInquiryRes.body.conversation.id, "c-linh-06");
    assert.equal(newInquiryRes.body.conversation.status, "Chưa trả lời");

    const detailRes = await api(thaoToken)("/conversations/c-linh-06");
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.conversation.request.packageId, "pkg-tn-nhom");
    const oldProp = detailRes.body.conversation.proposals.find((p) => p.id === oldProposalId);
    assert.ok(oldProp);
    assert.equal(oldProp.status, "replaced");
    const oldPropMsg = detailRes.body.conversation.messages.find(
      (m) => m.proposal?.id === oldProposalId,
    );
    assert.ok(oldPropMsg);
    assert.equal(oldPropMsg.proposal.status, "replaced");

    const staleRespond = await api(linhToken)("/conversations/c-linh-06/respond-proposal", {
      method: "POST",
      body: { decision: "accept", proposalId: oldProposalId },
    });
    assert.equal(staleRespond.status, 409);
  });
});
