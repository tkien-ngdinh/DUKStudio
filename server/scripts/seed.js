"use strict";

const { readFile } = require("node:fs/promises");
const { join } = require("node:path");
const bcrypt = require("bcryptjs");
const catalog = require("../db/seed-catalog.json");

const demoAccounts = [
  { username: "linh", name: "Linh", role: "customer" },
  { username: "customer2", name: "Customer 2", role: "customer" },
  { username: "thao", name: "Admin Thảo", role: "admin" },
  { username: "mai", name: "Mai", role: "staff" },
  { username: "tuan", name: "Tuấn", role: "staff" },
  { username: "staff3", name: "Khoa", role: "staff" },
  { username: "superadmin", name: "Superadmin", role: "superadmin" },
];

const catalogInserts = [
  [
    catalog.rooms,
    `INSERT INTO rooms (id, name)
    SELECT id, name FROM jsonb_to_recordset($1::jsonb) AS fixture(id text, name text)`,
  ],
  [
    catalog.services,
    `INSERT INTO services (id, name, description)
    SELECT id, name, description FROM jsonb_to_recordset($1::jsonb)
    AS fixture(id text, name text, description text)`,
  ],
  [
    catalog.packages,
    `INSERT INTO packages (
      id, service_id, default_room_id, name, price_vnd, price_unit, includes,
      makeup_minutes, shoot_minutes, max_select
    )
    SELECT id, service_id, default_room_id, name, price_vnd, price_unit, includes,
      makeup_minutes, shoot_minutes, max_select
    FROM jsonb_to_recordset($1::jsonb) AS fixture(
      id text, service_id text, default_room_id text, name text, price_vnd integer,
      price_unit text, includes text[], makeup_minutes integer, shoot_minutes integer,
      max_select integer
    )`,
  ],
  [
    catalog.extras,
    `INSERT INTO extras (id, name)
    SELECT id, name FROM jsonb_to_recordset($1::jsonb) AS fixture(id text, name text)`,
  ],
  [
    catalog.packageExtras,
    `INSERT INTO package_extras (package_id, extra_id)
    SELECT package_id, extra_id FROM jsonb_to_recordset($1::jsonb)
    AS fixture(package_id text, extra_id text)`,
  ],
  [
    catalog.accessories,
    `INSERT INTO accessories (id, name, price_vnd, unit, description)
    SELECT id, name, price_vnd, unit, description FROM jsonb_to_recordset($1::jsonb)
    AS fixture(id text, name text, price_vnd integer, unit text, description text)`,
  ],
  [
    catalog.samplePhotos,
    `INSERT INTO sample_photos (id, service_id, title, url, description)
    SELECT id, service_id, title, url, description FROM jsonb_to_recordset($1::jsonb)
    AS fixture(id text, service_id text, title text, url text, description text)`,
  ],
  [
    catalog.reviews,
    `INSERT INTO catalog_reviews (id, package_id, author, stars, body, review_date)
    SELECT id, package_id, author, stars, body, review_date FROM jsonb_to_recordset($1::jsonb)
    AS fixture(id text, package_id text, author text, stars integer, body text, review_date date)`,
  ],
];

async function seedDatabase(pool) {
  const [schema, users] = await Promise.all([
    readFile(join(__dirname, "../db/schema.sql"), "utf8"),
    Promise.all(
      demoAccounts.map(async ({ username, name, role }) => ({
        id: `u-${username}`,
        username,
        email: `${username}@gradstudio.test`,
        name,
        role,
        password_hash: await bcrypt.hash(`${username}-demo`, 10),
      })),
    ),
  ]);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('gradstudio.seed'))");
    await client.query("SET LOCAL search_path TO public");
    await client.query(schema);
    await client.query(
      `
      INSERT INTO users (id, username, email, name, role, password_hash, created_at)
      SELECT id, username, email, name, role, password_hash, '2026-10-01T08:00:00Z'
      FROM jsonb_to_recordset($1::jsonb)
      AS fixture(id text, username text, email text, name text, role text, password_hash text)
    `,
      [JSON.stringify(users)],
    );

    for (const [rows, sql] of catalogInserts) {
      await client.query(sql, [JSON.stringify(rows)]);
    }

    await client.query(`
      INSERT INTO staff (user_id, specialty) VALUES
        ('u-mai', 'makeup'), ('u-tuan', 'photographer'), ('u-staff3', 'photographer');
      INSERT INTO studio_settings (id, opens_at, closes_at, reminder_hours_before)
      VALUES (1, '08:00', '19:00', 24);
      INSERT INTO staff_busy_slots (staff_id, work_date, starts_at, ends_at, reason)
      VALUES ('u-mai', '2026-10-24', '08:00', '12:00', 'Trang điểm nhóm 4 người');

      INSERT INTO conversations (
        id, customer_id, package_id, preferred_date, preferred_time, status, created_at
      ) VALUES
        ('c-linh-06', 'u-linh', 'pkg-tn-premium', '2026-10-24', '09:00', 'Đang tư vấn', '2026-10-23T06:00:00Z'),
        ('c-customer2-01', 'u-customer2', 'pkg-chan-dung', '2026-10-25', '10:00', 'Chưa trả lời', '2026-10-23T06:30:00Z');
      INSERT INTO conversation_extras (conversation_id, extra_id) VALUES ('c-linh-06', 'ex-makeup');
      INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES
        ('m-linh-06-01', 'c-linh-06', 'u-linh', 'Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?', '2026-10-23T06:00:00Z'),
        ('m-linh-06-02', 'c-linh-06', 'u-thao', 'Dạ studio sẽ kiểm tra giờ của Mai và Tuấn rồi báo lại chị nhé.', '2026-10-23T06:05:00Z'),
        ('m-customer2-01', 'c-customer2-01', 'u-customer2', 'Studio còn lịch chụp chân dung sáng 25/10 không ạ?', '2026-10-23T06:30:00Z');
    `);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const pool = require("../src/db/pool");
  try {
    await seedDatabase(pool);
    console.log("GradStudio seed complete.");
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Seed failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { seedDatabase };
