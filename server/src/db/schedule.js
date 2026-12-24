"use strict";

const pool = require("./pool");

async function readDailySchedule(date) {
  const [settings, staff, rooms, busy] = await Promise.all([
    pool.query(
      `SELECT to_char(opens_at, 'HH24:MI') AS start, to_char(closes_at, 'HH24:MI') AS end
       FROM studio_settings WHERE id = 1`,
    ),
    pool.query(
      `SELECT s.user_id AS id, u.name, s.specialty AS role
       FROM staff s
       JOIN users u ON u.id = s.user_id
       ORDER BY array_position(ARRAY['u-mai', 'u-tuan', 'u-staff3']::text[], s.user_id), s.user_id`,
    ),
    pool.query("SELECT id, name FROM rooms ORDER BY id"),
    pool.query(
      `WITH busy_blocks AS (
         SELECT sb.staff_id AS resource_id, u.name AS resource_name, sb.starts_at, sb.ends_at,
                sb.reason, NULL::text AS booking_id
         FROM staff_busy_slots sb
         JOIN users u ON u.id = sb.staff_id
         WHERE sb.work_date = $1::date
         UNION ALL
         SELECT block.resource_id, block.resource_name, block.starts_at, block.ends_at,
                'Đặt lịch ' || b.code AS reason, b.code AS booking_id
         FROM bookings b
         JOIN users photographer ON photographer.id = b.photographer_id
         LEFT JOIN users makeup ON makeup.id = b.makeup_staff_id
         LEFT JOIN rooms room ON room.id = b.room_id
         CROSS JOIN LATERAL (VALUES
           (b.photographer_id, photographer.name, b.shoot_start, b.shoot_end),
           (b.makeup_staff_id, makeup.name, b.makeup_start, b.makeup_end),
           (b.room_id, room.name, b.shoot_start, b.shoot_end)
         ) AS block(resource_id, resource_name, starts_at, ends_at)
         WHERE b.shoot_date = $1::date
           AND b.status = 'Đã đặt lịch'
           AND block.resource_id IS NOT NULL
           AND block.starts_at IS NOT NULL
           AND block.ends_at IS NOT NULL
       )
       SELECT resource_id AS "resourceId", resource_name AS "resourceName",
              to_char(starts_at, 'HH24:MI') AS start, to_char(ends_at, 'HH24:MI') AS end,
              reason, booking_id AS "bookingId"
       FROM busy_blocks
       ORDER BY starts_at, ends_at, resource_id, booking_id`,
      [date],
    ),
  ]);

  const [openingHours] = settings.rows;
  if (!openingHours) throw new Error("Studio opening hours are not configured");

  return { date, openingHours, staff: staff.rows, rooms: rooms.rows, busy: busy.rows };
}

module.exports = { readDailySchedule };
