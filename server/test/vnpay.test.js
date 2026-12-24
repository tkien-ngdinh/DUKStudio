"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");

const vnpay = require("../src/services/vnpay");

const config = {
  tmnCode: "TESTTMN1",
  hashSecret: "test-only-hash-secret",
  url: "https://payment-gateway.invalid/paymentv2/vpcpay.html",
  returnUrl: "http://localhost:4173/thanh-toan/ket-qua",
};

// 2026-12-10 10:04:05 in Vietnam time, deliberately far from the APP_NOW story date.
const fixedClock = () => new Date("2026-12-10T03:04:05Z");

// Independent reference signer: sorted vnp_* params, URL-encoded with spaces as "+", HMAC-SHA512.
function sign(params, secret = config.hashSecret) {
  const payload = Object.keys(params)
    .filter((key) => key !== "vnp_SecureHash" && key !== "vnp_SecureHashType")
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto.createHmac("sha512", secret).update(Buffer.from(payload, "utf8")).digest("hex");
}

function build(overrides = {}) {
  return vnpay.buildPaymentUrl({
    config,
    clock: fixedClock,
    amountVnd: 540000,
    orderInfo: "DepositGS-1024",
    ipAddr: "127.0.0.1",
    ...overrides,
  });
}

function paramsOf(built) {
  return Object.fromEntries(new URL(built.url).searchParams);
}

function signedReturn(overrides = {}) {
  const params = {
    vnp_Amount: "54000000",
    vnp_BankCode: "NCB",
    vnp_OrderInfo: "DepositGS-1024",
    vnp_PayDate: "20261210100500",
    vnp_ResponseCode: "00",
    vnp_TmnCode: config.tmnCode,
    vnp_TransactionNo: "14000001",
    vnp_TransactionStatus: "00",
    vnp_TxnRef: "tx-dep-1024",
    ...overrides,
  };
  return { ...params, vnp_SecureHash: sign(params) };
}

test("R8 buildPaymentUrl signs sorted params with HMAC-SHA512", () => {
  const built = build();
  const params = paramsOf(built);

  assert.ok(built.url.startsWith(`${config.url}?`));
  assert.equal(params.vnp_TmnCode, config.tmnCode);
  assert.equal(params.vnp_ReturnUrl, config.returnUrl);
  assert.equal(params.vnp_Command, "pay");
  assert.equal(params.vnp_CurrCode, "VND");
  assert.match(params.vnp_SecureHash, /^[0-9a-f]{128}$/u);
  assert.equal(params.vnp_SecureHash, sign(params));
  assert.notEqual(params.vnp_SecureHash, sign(params, "another-secret"));

  const keys = [...new URL(built.url).searchParams.keys()].filter(
    (key) => key !== "vnp_SecureHash",
  );
  assert.deepEqual(keys, [...keys].sort());
});

test("R8 buildPaymentUrl sends amount x 100 as an integer string", () => {
  assert.equal(paramsOf(build({ amountVnd: 540000 })).vnp_Amount, "54000000");
  assert.equal(paramsOf(build({ amountVnd: 1260000 })).vnp_Amount, "126000000");
  assert.throws(() => build({ amountVnd: 540000.5 }));
  assert.throws(() => build({ amountVnd: 0 }));
});

test("R8 buildPaymentUrl uses a unique txn_ref per call", () => {
  const first = paramsOf(build()).vnp_TxnRef;
  const second = paramsOf(build()).vnp_TxnRef;

  assert.ok(first && second);
  assert.notEqual(first, second);
  assert.equal(paramsOf(build({ txnRef: "tx-dep-1024" })).vnp_TxnRef, "tx-dep-1024");
});

test("R8 buildPaymentUrl takes create and expire dates from the injected payment clock in UTC+07:00, not APP_NOW", () => {
  const built = build({ expiresInMinutes: 20 });
  const params = paramsOf(built);

  assert.equal(params.vnp_CreateDate, "20261210100405");
  assert.equal(params.vnp_ExpireDate, "20261210102405");
  assert.equal(new Date(built.expiresAt).getTime(), Date.parse("2026-12-10T10:24:05+07:00"));
  assert.match(built.expiresAt, /(?:Z|[+-]\d{2}:\d{2})$/u);
});

test("R8 verifyReturn accepts a correctly signed return", () => {
  assert.equal(vnpay.verifyReturn(signedReturn(), config), true);

  const built = build();
  assert.equal(vnpay.verifyReturn(paramsOf(built), config), true);
});

test("R8 verifyReturn rejects a tampered vnp_Amount", () => {
  const params = signedReturn();

  assert.equal(vnpay.verifyReturn(params, config), true);
  assert.equal(vnpay.verifyReturn({ ...params, vnp_Amount: "100" }, config), false);
});

test("R8 verifyReturn rejects a missing vnp_SecureHash", () => {
  const unsigned = signedReturn();
  delete unsigned.vnp_SecureHash;

  assert.equal(vnpay.verifyReturn(signedReturn(), config), true);
  assert.equal(vnpay.verifyReturn(unsigned, config), false);
  assert.equal(vnpay.verifyReturn({ ...unsigned, vnp_SecureHash: "" }, config), false);
});

test("R8 verifyReturn rejects a wrong-length hash without throwing", () => {
  const params = signedReturn();

  assert.equal(vnpay.verifyReturn(params, config), true);
  assert.doesNotThrow(() => vnpay.verifyReturn({ ...params, vnp_SecureHash: "abcd" }, config));
  assert.equal(vnpay.verifyReturn({ ...params, vnp_SecureHash: "abcd" }, config), false);
  assert.equal(
    vnpay.verifyReturn({ ...params, vnp_SecureHash: `${params.vnp_SecureHash}00` }, config),
    false,
  );
});

test("R8 verifyReturn does not treat vnp_ResponseCode=00 as success when the signature is invalid", () => {
  const params = signedReturn();
  const forged = { ...params, vnp_SecureHash: sign(params, "attacker-secret") };

  assert.equal(forged.vnp_ResponseCode, "00");
  assert.equal(forged.vnp_TransactionStatus, "00");
  assert.equal(vnpay.verifyReturn(params, config), true);
  assert.equal(vnpay.verifyReturn(forged, config), false);
});

test("R8 verifyReturn ignores vnp_SecureHash and vnp_SecureHashType when signing", () => {
  const params = signedReturn();

  assert.equal(vnpay.verifyReturn({ ...params, vnp_SecureHashType: "HmacSHA512" }, config), true);
  assert.equal(vnpay.verifyReturn({ ...params, vnp_ExtraField: "tampered" }, config), false);
});

test("R8 buildPaymentUrl refuses an empty or blank hashSecret", () => {
  assert.ok(build().url);
  for (const hashSecret of ["", "   ", undefined, null, 123]) {
    assert.throws(
      () => build({ config: { ...config, hashSecret } }),
      TypeError,
      `hashSecret ${String(hashSecret)}`,
    );
  }
  assert.throws(() => build({ config: undefined }), TypeError);
});

test("R8 verifyReturn returns false for an empty or missing hashSecret without throwing", () => {
  const params = signedReturn();
  const emptySecretReturn = { ...params, vnp_SecureHash: sign(params, "") };

  assert.equal(vnpay.verifyReturn(params, config), true);
  for (const hashSecret of ["", "   ", undefined, null]) {
    assert.doesNotThrow(() => vnpay.verifyReturn(emptySecretReturn, { ...config, hashSecret }));
    assert.equal(vnpay.verifyReturn(emptySecretReturn, { ...config, hashSecret }), false);
  }
  assert.equal(vnpay.verifyReturn(params, undefined), false);
});

test("R8 verifyReturn signs only vnp_ parameters", () => {
  const params = signedReturn();

  assert.equal(vnpay.verifyReturn(params, config), true);
  assert.equal(vnpay.verifyReturn({ ...params, status: "success", extra: "x" }, config), true);
  assert.equal(vnpay.verifyReturn({ ...params, vnp_Amount: "100" }, config), false);
});

test("R8 verifyReturn rejects params that are not a plain object", () => {
  assert.equal(vnpay.verifyReturn(signedReturn(), config), true);
  for (const params of [null, undefined, "vnp_Amount=1", 42, [], [signedReturn()]]) {
    assert.doesNotThrow(() => vnpay.verifyReturn(params, config));
    assert.equal(vnpay.verifyReturn(params, config), false);
  }
});

test("R8 verifyReturn rejects any vnp_ value that is not a string", () => {
  const params = signedReturn();

  assert.equal(vnpay.verifyReturn(params, config), true);
  for (const value of [["54000000"], 54000000, null, undefined, { a: 1 }, true]) {
    assert.doesNotThrow(() => vnpay.verifyReturn({ ...params, vnp_Amount: value }, config));
    assert.equal(vnpay.verifyReturn({ ...params, vnp_Amount: value }, config), false);
  }
});

test("R8 buildPaymentUrl rejects missing or blank required inputs", () => {
  assert.ok(build({ txnRef: "tx-dep-1024" }).url);
  for (const key of ["tmnCode", "url", "returnUrl"]) {
    for (const value of [undefined, "", "   ", 5]) {
      assert.throws(
        () => build({ config: { ...config, [key]: value } }),
        TypeError,
        `config.${key} ${String(value)}`,
      );
    }
  }
  for (const key of ["orderInfo", "ipAddr", "txnRef"]) {
    for (const value of ["", "   ", null, 5]) {
      assert.throws(() => build({ [key]: value }), TypeError, `${key} ${String(value)}`);
    }
  }
  assert.throws(() => build({ orderInfo: undefined }), TypeError);
  assert.throws(() => build({ ipAddr: undefined }), TypeError);
});

test("R8 buildPaymentUrl rejects an invalid clock", () => {
  assert.ok(build().url);
  assert.throws(() => build({ clock: undefined }), TypeError);
  assert.throws(() => build({ clock: "now" }), TypeError);
  assert.throws(() => build({ clock: () => new Date("not a date") }), TypeError);
  assert.throws(() => build({ clock: () => 1765335845000 }), TypeError);
});

test("R8 buildPaymentUrl rejects an invalid expiry window", () => {
  assert.ok(build({ expiresInMinutes: 15 }).url);
  for (const expiresInMinutes of [0, -5, Number.NaN, Infinity, "15", null]) {
    assert.throws(
      () => build({ expiresInMinutes }),
      TypeError,
      `expiresInMinutes ${String(expiresInMinutes)}`,
    );
  }
});

test("R8 buildPaymentUrl rejects an amount whose x 100 value is not a safe integer", () => {
  assert.equal(paramsOf(build({ amountVnd: 1800000 })).vnp_Amount, "180000000");
  assert.throws(() => build({ amountVnd: 2 ** 47 }), TypeError);
  assert.throws(() => build({ amountVnd: Number.MAX_SAFE_INTEGER }), TypeError);
  assert.throws(() => build({ amountVnd: "540000" }), TypeError);
});
