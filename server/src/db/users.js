"use strict";

const pool = require("./pool");

async function findUserForSignIn(identifier) {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, password_hash
     FROM users
     WHERE email = $1 OR username = $1
     ORDER BY (email = $1) DESC
     LIMIT 1`,
    [identifier.toLowerCase()],
  );
  return rows[0];
}

async function findUserProfile(id) {
  const { rows } = await pool.query("SELECT id, name, email FROM users WHERE id = $1", [id]);
  return rows[0];
}

module.exports = { findUserForSignIn, findUserProfile };
