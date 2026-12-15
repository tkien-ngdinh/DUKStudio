'use strict';

const { randomUUID } = require('node:crypto');
const pool = require('./pool');

async function listAdminAccounts() {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, created_at AS "createdAt"
     FROM users WHERE role = 'admin'
     ORDER BY created_at, id`,
  );
  return rows;
}

async function insertAdminAccount({ name, email, passwordHash, createdAt }) {
  const id = `u-${randomUUID()}`;
  const { rows } = await pool.query(
    `INSERT INTO users (id, username, name, email, password_hash, role, created_at)
     VALUES ($1, $1, $2, $3, $4, 'admin', $5)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email, role, created_at AS "createdAt"`,
    [id, name, email, passwordHash, createdAt],
  );
  return rows[0];
}

function formatSettings(row) {
  if (!row) throw new Error('Studio opening hours are not configured');

  return {
    openingHours: `${row.opens_at.slice(0, 5)} - ${row.closes_at.slice(0, 5)}`,
    reminderHoursBefore: row.reminder_hours_before,
  };
}

async function readStudioSettings() {
  const { rows } = await pool.query(
    'SELECT opens_at, closes_at, reminder_hours_before FROM studio_settings WHERE id = 1',
  );
  return formatSettings(rows[0]);
}

async function writeStudioSettings({ openingHours, reminderHoursBefore }) {
  const { rows } = await pool.query(
    `UPDATE studio_settings
     SET opens_at = $1::time, closes_at = $2::time, reminder_hours_before = $3
     WHERE id = 1
     RETURNING opens_at, closes_at, reminder_hours_before`,
    [openingHours.start, openingHours.end, reminderHoursBefore],
  );
  return formatSettings(rows[0]);
}

module.exports = { listAdminAccounts, insertAdminAccount, readStudioSettings, writeStudioSettings };
