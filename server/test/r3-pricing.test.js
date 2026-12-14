'use strict';

const assert = require('node:assert/strict');
const { beforeEach, describe, test } = require('node:test');
const pool = require('../src/db/pool');
const { resetDb, startApp } = require('./helpers');

async function proposeAndAccept(api, adminToken, customerToken, conversationId, proposalBody) {
  const propRes = await api(adminToken)(`/conversations/${conversationId}/propose-time`, {
    method: 'POST',
    body: proposalBody,
  });
  assert.equal(propRes.status, 200);

  const acceptRes = await api(customerToken)(`/conversations/${conversationId}/respond-proposal`, {
    method: 'POST',
    body: { decision: 'accept', proposalId: propRes.body.proposal.id },
  });
  assert.equal(acceptRes.status, 200);
}

function assertIntegerVndPrice(price, expected) {
  assert.equal(typeof price.total, 'number');
  assert.equal(typeof price.deposit, 'number');
  assert.equal(typeof price.remaining, 'number');
  assert.ok(Number.isInteger(price.total));
  assert.ok(Number.isInteger(price.deposit));
  assert.ok(Number.isInteger(price.remaining));
  assert.equal(price.total, price.deposit + price.remaining);
  assert.deepEqual(price, expected);
}

describe('R3 Server-side Pricing (/api/bookings)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  test('R3 fixed-price package (pkg-tn-premium) computes integer VND { total: 1800000, deposit: 540000, remaining: 1260000 }', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login('thao'), login('linh')]);

    await proposeAndAccept(api, thaoToken, linhToken, 'c-linh-06', {
      date: '2026-10-24',
      makeup: '13:00 - 14:00',
      shoot: '14:00 - 16:00',
      room: 'Phòng B',
    });

    const res = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: { conversationId: 'c-linh-06' },
    });
    assert.equal(res.status, 201);
    assertIntegerVndPrice(res.body.booking.price, {
      total: 1800000,
      deposit: 540000,
      remaining: 1260000,
    });

    const { rows } = await pool.query(
      'SELECT total_vnd, deposit_vnd, remaining_vnd FROM bookings WHERE code = $1',
      [res.body.booking.id],
    );
    assert.equal(typeof rows[0].total_vnd, 'number');
    assert.equal(typeof rows[0].deposit_vnd, 'number');
    assert.equal(typeof rows[0].remaining_vnd, 'number');
    assert.deepEqual(rows[0], {
      total_vnd: 1800000,
      deposit_vnd: 540000,
      remaining_vnd: 1260000,
    });
  });

  test('R3 extras do not change fixed package price', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login('thao'), login('linh')]);

    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-linh-06'");

    const inquiryRes = await api(linhToken)('/conversations', {
      method: 'POST',
      body: {
        packageId: 'pkg-tn-co-ban',
        preferredDate: '2026-10-28',
        extras: ['ex-makeup', 'ex-hair'],
        message: 'Em đặt gói cơ bản kèm ghi chú trang điểm và làm tóc.',
      },
    });
    assert.equal(inquiryRes.status, 201);
    const convId = inquiryRes.body.conversation.id;

    await proposeAndAccept(api, thaoToken, linhToken, convId, {
      date: '2026-10-28',
      makeup: '',
      shoot: '09:00 - 10:00',
      room: 'Phòng A',
    });

    const bookingRes = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: { conversationId: convId },
    });
    assert.equal(bookingRes.status, 201);
    assert.equal(bookingRes.body.booking.extras.length, 2);
    assertIntegerVndPrice(bookingRes.body.booking.price, {
      total: 1200000,
      deposit: 360000,
      remaining: 840000,
    });
  });

  test('R3 per-person package (pkg-ky-yeu) computes total = price * participantCount, 30% deposit, and 70% remaining as integer VND', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, customer2Token] = await Promise.all([login('thao'), login('customer2')]);

    // Mark c-customer2-01 completed so a new inquiry creates a fresh conversation for pkg-ky-yeu
    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-customer2-01'");

    const inquiryRes = await api(customer2Token)('/conversations', {
      method: 'POST',
      body: {
        packageId: 'pkg-ky-yeu',
        preferredDate: '2026-10-26',
        participantCount: 20,
        message: 'Lớp em 20 bạn muốn đặt gói kỷ yếu ngày 26/10.',
      },
    });
    assert.equal(inquiryRes.status, 201);
    const convId = inquiryRes.body.conversation.id;

    await proposeAndAccept(api, thaoToken, customer2Token, convId, {
      date: '2026-10-26',
      makeup: '',
      shoot: '08:00 - 11:00',
      room: '',
    });

    const bookingRes = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: { conversationId: convId },
    });
    assert.equal(bookingRes.status, 201);
    assert.equal(bookingRes.body.booking.packageId, 'pkg-ky-yeu');
    assert.equal(bookingRes.body.booking.makeup, null);
    assertIntegerVndPrice(bookingRes.body.booking.price, {
      total: 7000000,
      deposit: 2100000,
      remaining: 4900000,
    });

    const { rows } = await pool.query(
      'SELECT total_vnd, deposit_vnd, remaining_vnd FROM bookings WHERE code = $1',
      [bookingRes.body.booking.id],
    );
    assert.deepEqual(rows[0], {
      total_vnd: 7000000,
      deposit_vnd: 2100000,
      remaining_vnd: 4900000,
    });
  });

  test('R3 rejects or ignores client-supplied money/price fields on POST /api/bookings and never persists them', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, linhToken] = await Promise.all([login('thao'), login('linh')]);

    await proposeAndAccept(api, thaoToken, linhToken, 'c-linh-06', {
      date: '2026-10-24',
      makeup: '13:00 - 14:00',
      shoot: '14:00 - 16:00',
      room: 'Phòng B',
    });

    const tamperedRes = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: {
        conversationId: 'c-linh-06',
        price: { total: 1000, deposit: 300, remaining: 700 },
        total: 1000,
        total_vnd: 1000,
        deposit: 300,
        remaining: 700,
        status: 'Đã đặt lịch',
        paymentStatus: 'Đã thanh toán đủ',
        maxSelect: 99,
      },
    });

    assert.ok(tamperedRes.status === 400 || tamperedRes.status === 201);
    if (tamperedRes.status === 400) {
      assert.equal(tamperedRes.body.error.code, 'BAD_REQUEST');
      assert.ok(tamperedRes.body.error.fields);
      const { rows } = await pool.query('SELECT id FROM bookings');
      assert.equal(rows.length, 0);
    } else {
      assert.equal(tamperedRes.body.booking.status, 'Chờ cọc 30%');
      assert.equal(tamperedRes.body.booking.paymentStatus, 'Chưa cọc');
      assert.equal(tamperedRes.body.booking.maxSelect, 30);
      assertIntegerVndPrice(tamperedRes.body.booking.price, {
        total: 1800000,
        deposit: 540000,
        remaining: 1260000,
      });
      const { rows } = await pool.query(
        'SELECT total_vnd, deposit_vnd, remaining_vnd FROM bookings WHERE code = $1',
        [tamperedRes.body.booking.id],
      );
      assert.deepEqual(rows[0], {
        total_vnd: 1800000,
        deposit_vnd: 540000,
        remaining_vnd: 1260000,
      });
    }
  });

  test('R3 validates per-person computed total against PostgreSQL integer range at the upper boundary', async (t) => {
    const { api, login } = await startApp(t);
    const [thaoToken, customer2Token] = await Promise.all([login('thao'), login('customer2')]);

    await pool.query("UPDATE conversations SET status = 'Hoàn thành' WHERE id = 'c-customer2-01'");

    // Exceeding int4 max (7000 * 350000 = 2,450,000,000 > 2,147,483,647) is rejected with 400 on inquiry
    const overflowInquiry = await api(customer2Token)('/conversations', {
      method: 'POST',
      body: {
        packageId: 'pkg-ky-yeu',
        preferredDate: '2026-10-28',
        participantCount: 7000,
        message: 'Lớp em 7000 bạn.',
      },
    });
    assert.equal(overflowInquiry.status, 400);
    assert.equal(overflowInquiry.body.error.code, 'BAD_REQUEST');
    assert.ok(overflowInquiry.body.error.fields.participantCount);

    // Exact upper boundary (6135 * 350000 = 2,147,250,000 <= 2,147,483,647) succeeds
    const maxInquiry = await api(customer2Token)('/conversations', {
      method: 'POST',
      body: {
        packageId: 'pkg-ky-yeu',
        preferredDate: '2026-10-28',
        participantCount: 6135,
        message: 'Lớp em 6135 bạn.',
      },
    });
    assert.equal(maxInquiry.status, 201);
    const maxConvId = maxInquiry.body.conversation.id;

    await proposeAndAccept(api, thaoToken, customer2Token, maxConvId, {
      date: '2026-10-28',
      makeup: '',
      shoot: '08:00 - 11:00',
      room: '',
    });

    const maxBooking = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: { conversationId: maxConvId },
    });
    assert.equal(maxBooking.status, 201);
    assertIntegerVndPrice(maxBooking.body.booking.price, {
      total: 2147250000,
      deposit: 644175000,
      remaining: 1503075000,
    });

    // Existing DB inquiry with overflowing participantCount also returns 400 (never 500) on POST /api/bookings
    await pool.query(
      "UPDATE conversations SET participant_count = 7000 WHERE id = 'c-linh-06'",
    );
    await pool.query(
      "UPDATE conversations SET package_id = 'pkg-ky-yeu' WHERE id = 'c-linh-06'",
    );
    await proposeAndAccept(api, thaoToken, await login('linh'), 'c-linh-06', {
      date: '2026-10-29',
      makeup: '',
      shoot: '08:00 - 11:00',
      room: '',
    });
    const overflowBooking = await api(thaoToken)('/bookings', {
      method: 'POST',
      body: { conversationId: 'c-linh-06' },
    });
    assert.equal(overflowBooking.status, 400);
    assert.equal(overflowBooking.body.error.code, 'BAD_REQUEST');
    assert.ok(overflowBooking.body.error.fields.participantCount);
  });
});
