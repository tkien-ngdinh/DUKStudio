'use strict';

const assert = require('node:assert/strict');
const { beforeEach, describe, test } = require('node:test');
const { resetDb, startApp } = require('./helpers');

describe('Chat and Conversation API (/api/conversations)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('GET /api/conversations enforces role access, ownership, and status filtering', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, maiToken] = await Promise.all([
      login('thao'),
      login('linh'),
      login('mai'),
    ]);

    const unauthRes = await api()('/conversations');
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.body.error.code, 'UNAUTHORIZED');

    const staffRes = await api(maiToken)('/conversations');
    assert.equal(staffRes.status, 403);
    assert.equal(staffRes.body.error.code, 'FORBIDDEN');

    const adminRes = await api(thaoToken)('/conversations');
    assert.equal(adminRes.status, 200);
    assert.ok(Array.isArray(adminRes.body.conversations));
    const adminIds = adminRes.body.conversations.map((c) => c.id);
    assert.ok(adminIds.includes('c-linh-06'));
    assert.ok(adminIds.includes('c-customer2-01'));

    const filteredRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent('Chưa trả lời')}`,
    );
    assert.equal(filteredRes.status, 200);
    assert.ok(filteredRes.body.conversations.length >= 1);
    for (const conv of filteredRes.body.conversations) {
      assert.equal(conv.status, 'Chưa trả lời');
    }

    const linhRes = await api(linhToken)('/conversations');
    assert.equal(linhRes.status, 200);
    assert.ok(Array.isArray(linhRes.body.conversations));
    assert.ok(linhRes.body.conversations.length >= 1);
    for (const conv of linhRes.body.conversations) {
      assert.equal(conv.customerId, 'u-linh');
    }

    const injectionRes = await api(thaoToken)(
      `/conversations?status=${encodeURIComponent("' OR '1'='1")}`,
    );
    assert.notEqual(injectionRes.status, 500);
    assert.ok(
      injectionRes.status === 400
        || (injectionRes.status === 200
          && Array.isArray(injectionRes.body.conversations)
          && injectionRes.body.conversations.length === 0),
    );
    if (injectionRes.status === 400) {
      assert.equal(injectionRes.body.error.code, 'BAD_REQUEST');
    }
  });

  test('GET /api/conversations/:id allows owner and admin, denies other customers, and 404s on unknown id', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login('thao'),
      login('linh'),
      login('customer2'),
    ]);

    const ownerRes = await api(linhToken)('/conversations/c-linh-06');
    assert.equal(ownerRes.status, 200);
    assert.equal(ownerRes.body.conversation.id, 'c-linh-06');
    assert.equal(ownerRes.body.conversation.customerId, 'u-linh');
    assert.ok(Array.isArray(ownerRes.body.conversation.messages));
    assert.ok(ownerRes.body.conversation.messages.length >= 2);
    if (ownerRes.body.conversation.proposals !== undefined) {
      assert.ok(Array.isArray(ownerRes.body.conversation.proposals));
    }

    const adminRes = await api(thaoToken)('/conversations/c-linh-06');
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.conversation.id, 'c-linh-06');
    assert.ok(Array.isArray(adminRes.body.conversation.messages));

    const otherCustomerRes = await api(customer2Token)('/conversations/c-linh-06');
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, 'FORBIDDEN');

    const notFoundRes = await api(thaoToken)('/conversations/c-999');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, 'NOT_FOUND');
  });

  test('POST /api/conversations creates or reuses inquiry for customer, validates fields, and rejects non-customers', async (t) => {
    const { api, login } = await startApp(t);
    const [linhToken, thaoToken, maiToken] = await Promise.all([
      login('linh'),
      login('thao'),
      login('mai'),
    ]);

    const validPayload = {
      packageId: 'pkg-tn-premium',
      preferredDate: '2026-10-24',
      preferredTime: '09:00',
      extras: ['ex-makeup'],
      message: 'Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?',
      notes: 'Cần hỗ trợ 1 bộ áo cử nhân',
    };

    const invalidRes = await api(linhToken)('/conversations', {
      method: 'POST',
      body: { packageId: '', preferredDate: '', message: '' },
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, 'BAD_REQUEST');
    assert.ok(invalidRes.body.error.fields);
    assert.ok(invalidRes.body.error.fields.packageId);
    assert.ok(invalidRes.body.error.fields.preferredDate);
    assert.ok(invalidRes.body.error.fields.message);

    const adminDeniedRes = await api(thaoToken)('/conversations', {
      method: 'POST',
      body: validPayload,
    });
    assert.equal(adminDeniedRes.status, 403);
    assert.equal(adminDeniedRes.body.error.code, 'FORBIDDEN');

    const staffDeniedRes = await api(maiToken)('/conversations', {
      method: 'POST',
      body: validPayload,
    });
    assert.equal(staffDeniedRes.status, 403);
    assert.equal(staffDeniedRes.body.error.code, 'FORBIDDEN');

    const createdRes = await api(linhToken)('/conversations', {
      method: 'POST',
      body: validPayload,
    });
    assert.ok(createdRes.status === 201 || createdRes.status === 200);
    assert.equal(createdRes.body.conversation.customerId, 'u-linh');
    assert.equal(createdRes.body.conversation.status, 'Chưa trả lời');
    assert.ok(Array.isArray(createdRes.body.conversation.messages));
    assert.ok(createdRes.body.conversation.messages.length >= 1);
  });

  test('POST /api/conversations/:id/messages appends messages, advances status on admin reply, and enforces ownership/validation', async (t) => {
    const { api, login } = await startApp(t);
    const [linhToken, customer2Token, thaoToken] = await Promise.all([
      login('linh'),
      login('customer2'),
      login('thao'),
    ]);

    const emptyRes = await api(linhToken)('/conversations/c-linh-06/messages', {
      method: 'POST',
      body: { text: '' },
    });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, 'BAD_REQUEST');
    assert.ok(emptyRes.body.error.fields.text);

    const otherCustomerRes = await api(customer2Token)('/conversations/c-linh-06/messages', {
      method: 'POST',
      body: { text: 'Unauthorized message attempt' },
    });
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, 'FORBIDDEN');

    const customerMsgRes = await api(linhToken)('/conversations/c-linh-06/messages', {
      method: 'POST',
      body: { text: 'Dạ em chọn ảnh trong thời hạn bao lâu ạ?' },
    });
    assert.ok(customerMsgRes.status === 201 || customerMsgRes.status === 200);
    assert.equal(customerMsgRes.body.message.sender, 'customer');
    assert.equal(customerMsgRes.body.message.text, 'Dạ em chọn ảnh trong thời hạn bao lâu ạ?');

    const adminReplyRes = await api(thaoToken)('/conversations/c-customer2-01/messages', {
      method: 'POST',
      body: { text: 'Dạ studio còn lịch sáng 25/10 ạ.' },
    });
    assert.ok(adminReplyRes.status === 201 || adminReplyRes.status === 200);
    assert.equal(adminReplyRes.body.message.sender, 'admin');

    const updatedConvRes = await api(thaoToken)('/conversations/c-customer2-01');
    assert.equal(updatedConvRes.status, 200);
    assert.equal(updatedConvRes.body.conversation.status, 'Đang tư vấn');
  });

  test('POST /api/conversations/:id/propose-time creates proposal, replaces prior pending proposal, and enforces admin/validation/404', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([
      login('thao'),
      login('linh'),
    ]);

    const validProposal = {
      date: '2026-10-24',
      makeup: '13:00 - 14:00',
      shoot: '14:00 - 16:00',
      room: 'Phòng B',
      text: 'Studio đề xuất lịch chụp 14:00 ngày 24/10 tại Phòng B nhé!',
    };

    const nonAdminRes = await api(linhToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: validProposal,
    });
    assert.equal(nonAdminRes.status, 403);
    assert.equal(nonAdminRes.body.error.code, 'FORBIDDEN');

    const invalidRes = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: { date: '', makeup: '', shoot: '', room: '' },
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, 'BAD_REQUEST');
    assert.ok(invalidRes.body.error.fields.date);
    assert.ok(invalidRes.body.error.fields.makeup);
    assert.ok(invalidRes.body.error.fields.shoot);
    assert.ok(invalidRes.body.error.fields.room);

    const notFoundRes = await api(thaoToken)('/conversations/c-999/propose-time', {
      method: 'POST',
      body: validProposal,
    });
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.code, 'NOT_FOUND');

    const firstRes = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: validProposal,
    });
    assert.equal(firstRes.status, 200);
    assert.equal(typeof firstRes.body.proposal.id, 'string');
    assert.ok(firstRes.body.proposal.id.length > 0);
    assert.equal(firstRes.body.proposal.status, 'pending');
    assert.equal(firstRes.body.proposal.room, 'Phòng B');
    assert.equal(firstRes.body.message.proposal.id, firstRes.body.proposal.id);

    const secondRes = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: {
        date: '2026-10-25',
        makeup: '14:00 - 15:00',
        shoot: '15:00 - 17:00',
        room: 'Phòng B',
        text: 'Studio cập nhật lịch ngày 25/10.',
      },
    });
    assert.equal(secondRes.status, 200);
    assert.notEqual(secondRes.body.proposal.id, firstRes.body.proposal.id);
    assert.equal(secondRes.body.proposal.status, 'pending');

    const detailRes = await api(thaoToken)('/conversations/c-linh-06');
    assert.equal(detailRes.status, 200);
    const firstMsgWithProposal = detailRes.body.conversation.messages.find(
      (m) => m.proposal && m.proposal.id === firstRes.body.proposal.id,
    );
    assert.ok(firstMsgWithProposal);
    assert.equal(firstMsgWithProposal.proposal.status, 'replaced');
  });

  test('POST /api/conversations/:id/respond-proposal handles accept, decline, stale 409, validation 400, and ownership 403', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken, customer2Token] = await Promise.all([
      login('thao'),
      login('linh'),
      login('customer2'),
    ]);

    const prop1Res = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: {
        date: '2026-10-24',
        makeup: '13:00 - 14:00',
        shoot: '14:00 - 16:00',
        room: 'Phòng B',
      },
    });
    assert.equal(prop1Res.status, 200);
    const prop1Id = prop1Res.body.proposal.id;

    const missingProposalIdRes = await api(linhToken)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'accept' },
    });
    assert.equal(missingProposalIdRes.status, 400);
    assert.equal(missingProposalIdRes.body.error.code, 'BAD_REQUEST');
    assert.ok(missingProposalIdRes.body.error.fields.proposalId);

    const invalidDecisionRes = await api(linhToken)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'invalid_choice', proposalId: prop1Id },
    });
    assert.equal(invalidDecisionRes.status, 400);
    assert.equal(invalidDecisionRes.body.error.code, 'BAD_REQUEST');
    assert.ok(invalidDecisionRes.body.error.fields.decision);

    const otherCustomerRes = await api(customer2Token)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'accept', proposalId: prop1Id },
    });
    assert.equal(otherCustomerRes.status, 403);
    assert.equal(otherCustomerRes.body.error.code, 'FORBIDDEN');

    const declineRes = await api(linhToken)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'decline', proposalId: prop1Id },
    });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.body.status, 'Đang tư vấn');
    assert.equal(declineRes.body.proposal.id, prop1Id);
    assert.equal(declineRes.body.proposal.status, 'declined');

    const prop2Res = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: {
        date: '2026-10-25',
        makeup: '14:00 - 15:00',
        shoot: '15:00 - 17:00',
        room: 'Phòng B',
      },
    });
    assert.equal(prop2Res.status, 200);
    const prop2Id = prop2Res.body.proposal.id;

    const prop3Res = await api(thaoToken)('/conversations/c-linh-06/propose-time', {
      method: 'POST',
      body: {
        date: '2026-10-26',
        makeup: '15:00 - 16:00',
        shoot: '16:00 - 18:00',
        room: 'Phòng B',
      },
    });
    assert.equal(prop3Res.status, 200);
    const prop3Id = prop3Res.body.proposal.id;

    const staleRes = await api(linhToken)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'accept', proposalId: prop2Id },
    });
    assert.equal(staleRes.status, 409);
    assert.equal(staleRes.body.error.code, 'CONFLICT');

    const acceptRes = await api(linhToken)('/conversations/c-linh-06/respond-proposal', {
      method: 'POST',
      body: { decision: 'accept', proposalId: prop3Id },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.status, 'Đã chốt lịch');
    assert.equal(acceptRes.body.proposal.id, prop3Id);
    assert.equal(acceptRes.body.proposal.status, 'agreed');
  });
});
