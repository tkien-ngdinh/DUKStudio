'use strict';

const { APP_NOW, DATABASE_URL, JWT_SECRET, PORT = '3001' } = process.env;

if (!JWT_SECRET?.trim()) {
  console.error('JWT_SECRET is required. Set it before starting the server.');
  process.exit(1);
}

module.exports = Object.freeze({
  APP_NOW,
  DATABASE_URL,
  JWT_SECRET,
  PORT: Number(PORT),
});
