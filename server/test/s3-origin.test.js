"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { resetDb, startApp } = require("./helpers");

before(() => resetDb());

test("S3 a cross-origin profile request gets no wildcard or reflected origin", async (t) => {
  const { api, login } = await startApp(t);
  const getProfile = api(await login("linh"));
  const origin = "http://attacker.example";

  const ordinary = await getProfile("/auth/me");
  assert.equal(ordinary.status, 200);
  assert.equal(ordinary.body.user.id, "u-linh");

  const crossOrigin = await getProfile("/auth/me", { headers: { Origin: origin } });
  assert.equal(crossOrigin.status, 200);
  assert.deepEqual(crossOrigin.body, ordinary.body);
  const allowedOrigin = crossOrigin.headers.get("access-control-allow-origin");
  assert.notEqual(allowedOrigin, "*");
  assert.notEqual(allowedOrigin, origin);
});

test("S3 an untrusted preflight reaches the profile route without CORS permission", async (t) => {
  const { api, login } = await startApp(t);
  const profile = await api(await login("linh"))("/auth/me");
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.id, "u-linh");

  const preflight = await api()("/auth/me", {
    method: "OPTIONS",
    headers: {
      Origin: "http://attacker.example",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  });
  assert.equal(preflight.status, 200);
  assert.ok(
    preflight.headers
      .get("Allow")
      ?.split(",")
      .map((method) => method.trim())
      .includes("GET"),
  );
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(preflight.headers.get("Access-Control-Allow-Credentials"), null);
});
