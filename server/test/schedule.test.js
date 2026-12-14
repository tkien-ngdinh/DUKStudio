'use strict';

const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');
const pool = require('../src/db/pool');
const { resetDb, startApp } = require('./helpers');

const seedDay = '2026-10-24';
const otherDay = '2026-10-25';
const approvedKhoaId = 'u-staff3';
const schedulePath = (date) => `/schedule?${new URLSearchParams({ date })}`;

beforeEach(() => resetDb());

test('daily schedule loads only the requested day with Admin access', async (t) => {
  const { api, login } = await startApp(t);
  const [thao, linh, tuan] = await Promise.all([login('thao'), login('linh'), login('tuan')]);
  assert.equal((await api()(schedulePath(seedDay))).status, 401);
  for (const token of [linh, tuan]) {
    assert.equal((await api(token)(schedulePath(seedDay))).status, 403);
  }

  const firstDay = await api(thao)(schedulePath(seedDay));
  assert.equal(firstDay.status, 200);
  assert.equal(firstDay.body.date, seedDay);
  assert.deepEqual(firstDay.body.openingHours, { start: '08:00', end: '19:00' });
  assert.deepEqual(firstDay.body.staff.toSorted((a, b) => a.id.localeCompare(b.id)), [
    { id: approvedKhoaId, name: 'Khoa', role: 'photographer' },
    { id: 'u-mai', name: 'Mai', role: 'makeup' },
    { id: 'u-tuan', name: 'Tuấn', role: 'photographer' },
  ].toSorted((a, b) => a.id.localeCompare(b.id)));
  assert.deepEqual(firstDay.body.rooms.toSorted((a, b) => a.id.localeCompare(b.id)), [
    { id: 'room-a', name: 'Phòng A' }, { id: 'room-b', name: 'Phòng B' },
  ]);
  assert.deepEqual(firstDay.body.busy, [{
    resourceId: 'u-mai', resourceName: 'Mai', start: '08:00', end: '12:00',
    reason: 'Trang điểm nhóm 4 người', bookingId: null,
  }]);

  const secondDay = await api(thao)(schedulePath(otherDay));
  assert.equal(secondDay.status, 200);
  assert.equal(secondDay.body.date, otherDay);
  assert.deepEqual(secondDay.body.busy, []);
});

async function insertBooking(conversationId, customerId, proposalId, status) {
  await pool.query(
    `INSERT INTO proposals (id, conversation_id, shoot_date, shoot_start, shoot_end,
      photographer_id, makeup_start, makeup_end, makeup_staff_id, room_id, status)
     VALUES ($1, $2, $3, '14:00', '16:00', 'u-tuan', '13:00', '14:00', 'u-mai', 'room-b', 'agreed')`,
    [proposalId, conversationId, seedDay],
  );
  const { rows } = await pool.query(
    `INSERT INTO bookings (conversation_id, proposal_id, customer_id, package_id, shoot_date,
      shoot_start, shoot_end, photographer_id, makeup_start, makeup_end, makeup_staff_id,
      room_id, status, total_vnd, deposit_vnd, remaining_vnd, max_select)
     VALUES ($1, $2, $3, 'pkg-tn-premium', $4, '14:00', '16:00', 'u-tuan', '13:00', '14:00',
      'u-mai', 'room-b', $5, 1800000, 540000, 1260000, 30) RETURNING code`,
    [conversationId, proposalId, customerId, seedDay, status],
  );
  return rows[0].code;
}

test('daily schedule shows confirmed booking blocks and excludes pending or cancelled bookings', async (t) => {
  const confirmed = await insertBooking('c-linh-06', 'u-linh', 'schedule-confirmed', 'Đã đặt lịch');
  await pool.query(
    'INSERT INTO conversations (id, customer_id, package_id, preferred_date) VALUES ($1, $2, $3, $4)',
    ['c-schedule-pending', 'u-customer2', 'pkg-tn-premium', seedDay],
  );
  await insertBooking('c-schedule-pending', 'u-customer2', 'schedule-pending', 'Chờ cọc 30%');
  const { api, login } = await startApp(t);
  const get = api(await login('thao'));
  const first = await get(schedulePath(seedDay));
  assert.equal(first.status, 200);
  const blocks = first.body.busy.filter(({ bookingId }) => bookingId !== null);
  assert.equal(blocks.length, 3);
  assert.ok(blocks.every(({ bookingId, reason }) => bookingId === confirmed && typeof reason === 'string' && reason.length > 0));
  assert.deepEqual(blocks.map(({ resourceId, start, end }) => [resourceId, start, end]).sort(), [
    ['room-b', '14:00', '16:00'], ['u-mai', '13:00', '14:00'], ['u-tuan', '14:00', '16:00'],
  ]);

  await pool.query("UPDATE bookings SET status = 'Đã hủy' WHERE code = $1", [confirmed]);
  const afterCancellation = await get(schedulePath(seedDay));
  assert.equal(afterCancellation.status, 200);
  assert.deepEqual(afterCancellation.body.busy, first.body.busy.filter(({ bookingId }) => bookingId === null));
});

test('S1 daily schedule rejects ambiguous, invalid and SQL-shaped dates', async (t) => {
  const { api, login } = await startApp(t);
  const get = api(await login('thao'));
  const valid = await get(schedulePath(seedDay));
  assert.equal(valid.status, 200);
  assert.equal(valid.body.date, seedDay);
  const repeated = new URLSearchParams([['date', seedDay], ['date', otherDay]]);
  const paths = ['/schedule', `/schedule?${repeated}`, ...[
    '', '2026-02-30', '2026-2-4', '0000-01-01', "' OR '1'='1", "'; DROP TABLE users; --",
  ].map(schedulePath)];

  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status, 400);
    assert.deepEqual(response.body, {
      error: {
        code: 'BAD_REQUEST', message: 'Invalid schedule query',
        fields: { date: 'Date is required in format YYYY-MM-DD' },
      },
    });
  }

  assert.deepEqual((await get(schedulePath(seedDay))).body, valid.body);
  assert.equal((await api(await login('thao'))('/auth/me')).status, 200);
});
