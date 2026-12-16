'use strict';

const path = require('node:path');

const {
  APP_NOW,
  DATABASE_URL,
  JWT_SECRET,
  PORT = '3001',
  UPLOAD_DIR,
  VNP_HASH_SECRET,
  VNP_RETURN_URL,
  VNP_TMN_CODE,
  VNP_URL,
} = process.env;

if (!JWT_SECRET?.trim()) {
  console.error('JWT_SECRET is required. Set it before starting the server.');
  process.exit(1);
}

const port = Number(PORT);
if (!/^[0-9]+$/u.test(PORT.trim()) || port > 65535) {
  console.error('PORT must be an integer from 0 to 65535.');
  process.exit(1);
}

const uploadDir = UPLOAD_DIR?.trim() || './uploads';
const relativeToSource = path.relative(path.resolve(__dirname, '..'), path.resolve(uploadDir));
const outsideSource = relativeToSource === '..'
  || relativeToSource.startsWith(`..${path.sep}`)
  || path.isAbsolute(relativeToSource);
if (uploadDir.includes('\0') || !outsideSource) {
  console.error('UPLOAD_DIR must be a valid directory outside server/src.');
  process.exit(1);
}

module.exports = Object.freeze({
  APP_NOW,
  DATABASE_URL,
  JWT_SECRET,
  PORT: port,
  UPLOAD_DIR: uploadDir,
  VNP_HASH_SECRET,
  VNP_RETURN_URL,
  VNP_TMN_CODE,
  VNP_URL,
});
