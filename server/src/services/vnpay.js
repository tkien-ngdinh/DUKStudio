'use strict';

const crypto = require('node:crypto');

const DEFAULT_EXPIRES_IN_MINUTES = 15;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad(value) {
  return String(value).padStart(2, '0');
}

// Formats an instant as yyyyMMddHHmmss in Vietnam time (UTC+07:00).
function formatVnpDate(date) {
  const local = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return `${local.getUTCFullYear()}${pad(local.getUTCMonth() + 1)}${pad(local.getUTCDate())}`
    + `${pad(local.getUTCHours())}${pad(local.getUTCMinutes())}${pad(local.getUTCSeconds())}`;
}

function toOffsetIso(date) {
  return `${new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 19)}+07:00`;
}

function encode(value) {
  return encodeURIComponent(value).replace(/%20/gu, '+');
}

function signableQuery(params) {
  return Object.keys(params)
    .filter((key) => key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType')
    .sort()
    .map((key) => `${key}=${encode(String(params[key]))}`)
    .join('&');
}

function computeHash(params, hashSecret) {
  return crypto.createHmac('sha512', hashSecret).update(Buffer.from(signableQuery(params), 'utf8')).digest('hex');
}

function buildPaymentUrl({
  config,
  clock,
  amountVnd,
  orderInfo,
  ipAddr,
  txnRef = crypto.randomUUID().replace(/-/gu, ''),
  expiresInMinutes = DEFAULT_EXPIRES_IN_MINUTES,
}) {
  if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0) {
    throw new TypeError('amountVnd must be a positive integer number of VND.');
  }

  const createdAt = clock();
  const expiresAt = new Date(createdAt.getTime() + expiresInMinutes * 60 * 1000);
  const params = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: config.tmnCode,
    vnp_Amount: String(amountVnd * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: orderInfo,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: config.returnUrl,
    vnp_IpAddr: ipAddr,
    vnp_CreateDate: formatVnpDate(createdAt),
    vnp_ExpireDate: formatVnpDate(expiresAt),
  };
  const query = `${signableQuery(params)}&vnp_SecureHash=${computeHash(params, config.hashSecret)}`;

  return { url: `${config.url}?${query}`, txnRef, expiresAt: toOffsetIso(expiresAt) };
}

// Checks only the signature. Callers must still compare the amount, txn_ref and response codes.
function verifyReturn(params, config) {
  const received = params?.vnp_SecureHash;
  if (typeof received !== 'string' || !/^[0-9a-f]{128}$/iu.test(received)) return false;

  const expected = Buffer.from(computeHash(params, config.hashSecret), 'hex');
  const actual = Buffer.from(received, 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

module.exports = { buildPaymentUrl, verifyReturn };
