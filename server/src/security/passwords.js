"use strict";

const { createHash } = require("node:crypto");
const bcrypt = require("bcryptjs");

const longPasswordPrefix = "bcrypt-sha256:";

function digestLongPassword(password) {
  return createHash("sha256").update(password, "utf8").digest("base64");
}

async function hashPassword(password) {
  if (!bcrypt.truncates(password)) return bcrypt.hash(password, 10);

  // Mark prehashed passwords so existing accounts keep their bcrypt format.
  return longPasswordPrefix + (await bcrypt.hash(digestLongPassword(password), 10));
}

function comparePassword(password, hash) {
  if (!hash.startsWith(longPasswordPrefix)) return bcrypt.compare(password, hash);

  return bcrypt.compare(digestLongPassword(password), hash.slice(longPasswordPrefix.length));
}

module.exports = { comparePassword, hashPassword };
