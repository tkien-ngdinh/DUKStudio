'use strict';

const assert = require('node:assert/strict');
const { after, beforeEach, test } = require('node:test');

const { checkClash } = require('../src/services/clash');
const pool = require('../src/db/pool');
const { seedDatabase } = require('../scripts/seed');

beforeEach(async () => {
  await seedDatabase(pool);
});

after(() => pool.end());

test('R1 clash at 09:00 names Mai and 08:00-12:00', async () => {
  const result = await checkClash({
    date: '2026-10-24',
    time: '09:00',
    packageId: 'pkg-tn-premium',
    makeupArtistId: 'u-mai',
    photographerId: 'u-tuan',
    roomId: 'room-b',
  });

  assert.equal(result.clash, true);
  assert.equal(result.slot, undefined);
  assert.match(result.explanation, /Mai/u);
  assert.match(result.explanation, /08:00[–-]12:00/u);

  const maiConflict = result.conflicts.find((c) => c.resourceId === 'u-mai');
  assert.ok(maiConflict, 'Expected a conflict entry for Mai');
  assert.equal(maiConflict.resourceName, 'Mai');
  assert.equal(maiConflict.start, '08:00');
  assert.equal(maiConflict.end, '12:00');

  const slot1400 = result.suggestions.find((s) => s.time === '14:00');
  assert.ok(slot1400, 'Expected 14:00 to be suggested as a free slot');
  assert.deepEqual(slot1400.makeup, {
    start: '13:00',
    end: '14:00',
    staffId: 'u-mai',
    staffName: 'Mai',
  });
  assert.deepEqual(slot1400.shoot, {
    start: '14:00',
    end: '16:00',
    staffId: 'u-tuan',
    staffName: 'Tuấn',
    roomId: 'room-b',
    roomName: 'Phòng B',
  });
});

test('R1 free slot 13:00-14:00 is accepted', async () => {
  const result = await checkClash({
    date: '2026-10-24',
    time: '14:00',
    packageId: 'pkg-tn-premium',
    makeupArtistId: 'u-mai',
    photographerId: 'u-tuan',
    roomId: 'room-b',
  });

  assert.equal(result.clash, false);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.suggestions, []);
  assert.deepEqual(result.slot, {
    makeup: {
      start: '13:00',
      end: '14:00',
      staffId: 'u-mai',
      staffName: 'Mai',
    },
    shoot: {
      start: '14:00',
      end: '16:00',
      staffId: 'u-tuan',
      staffName: 'Tuấn',
      roomId: 'room-b',
      roomName: 'Phòng B',
    },
  });
});

test('R1 cho_coc does not block', async () => {
  await pool.query(`
    INSERT INTO proposals (
      id, conversation_id, shoot_date, shoot_start, shoot_end,
      photographer_id, makeup_start, makeup_end, makeup_staff_id, room_id, status
    ) VALUES (
      'prop-r1-test', 'c-linh-06', '2026-10-24', '14:00', '16:00',
      'u-tuan', '13:00', '14:00', 'u-mai', 'room-b', 'agreed'
    )
  `);

  const inserted = await pool.query(`
    INSERT INTO bookings (
      conversation_id, proposal_id, customer_id, package_id,
      shoot_date, shoot_start, shoot_end, photographer_id,
      makeup_start, makeup_end, makeup_staff_id, room_id,
      status, total_vnd, deposit_vnd, remaining_vnd, max_select
    ) VALUES (
      'c-linh-06', 'prop-r1-test', 'u-linh', 'pkg-tn-premium',
      '2026-10-24', '14:00', '16:00', 'u-tuan',
      '13:00', '14:00', 'u-mai', 'room-b',
      'Chờ cọc 30%', 1500000, 450000, 1050000, 10
    )
    RETURNING id, code
  `);

  const booking = inserted.rows[0];

  const pendingResult = await checkClash({
    date: '2026-10-24',
    time: '14:00',
    packageId: 'pkg-tn-premium',
    makeupArtistId: 'u-mai',
    photographerId: 'u-tuan',
    roomId: 'room-b',
  });
  assert.equal(pendingResult.clash, false);
  assert.deepEqual(pendingResult.conflicts, []);

  await pool.query(
    `UPDATE bookings SET status = 'Đã đặt lịch' WHERE id = $1`,
    [booking.id],
  );

  const bookedResult = await checkClash({
    date: '2026-10-24',
    time: '14:00',
    packageId: 'pkg-tn-premium',
    makeupArtistId: 'u-mai',
    photographerId: 'u-tuan',
    roomId: 'room-b',
  });
  assert.equal(bookedResult.clash, true);

  const conflictIds = new Set(bookedResult.conflicts.map((c) => c.resourceId));
  assert.ok(conflictIds.has('u-mai'), 'Expected Đã đặt lịch booking to block makeup staff');
  assert.ok(conflictIds.has('u-tuan'), 'Expected Đã đặt lịch booking to block photographer');
  assert.ok(conflictIds.has('room-b'), 'Expected Đã đặt lịch booking to block room');
  assert.ok(bookedResult.conflicts.every((c) => c.bookingId === booking.code));

  const selfExcludedResult = await checkClash({
    date: '2026-10-24',
    time: '14:00',
    packageId: 'pkg-tn-premium',
    makeupArtistId: 'u-mai',
    photographerId: 'u-tuan',
    roomId: 'room-b',
    ignoreBookingId: booking.code,
  });
  assert.equal(selfExcludedResult.clash, false);
  assert.deepEqual(selfExcludedResult.conflicts, []);
});
