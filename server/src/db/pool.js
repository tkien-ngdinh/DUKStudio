'use strict';

const { Pool } = require('pg');
const { DATABASE_URL } = require('../config/env');

if (!DATABASE_URL?.trim()) {
  throw new Error('DATABASE_URL is required. Set it to the local GradStudio database.');
}

module.exports = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
