'use strict';

const { APP_NOW, DATABASE_URL, JWT_SECRET, PORT = '3001', UPLOAD_DIR } = process.env;

if (!JWT_SECRET?.trim()) {
  console.error('JWT_SECRET is required. Set it before starting the server.');
  process.exit(1);
}

const port = Number(PORT);
if (!/^[0-9]+$/u.test(PORT.trim()) || port > 65535) {
  console.error('PORT must be an integer from 0 to 65535.');
  process.exit(1);
}

module.exports = Object.freeze({
  APP_NOW,
  DATABASE_URL,
  JWT_SECRET,
  PORT: port,
  UPLOAD_DIR: UPLOAD_DIR?.trim() || './uploads',
});
