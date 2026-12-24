"use strict";

const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { before, test } = require("node:test");
const { Router } = require("express");
const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../src/config/env");
const { requireAuth, requireRole } = require("../src/middleware/auth");
const { resetDb, startApp } = require("./helpers");

const linh = { id: "u-linh", name: "Linh", email: "linh@gradstudio.test", role: "customer" };
const unauthenticated = {
  error: { code: "UNAUTHORIZED", message: "Missing or expired authentication token" },
};

before(() => resetDb());

function signFixture({ secret = JWT_SECRET, algorithm = "HS256", expiresIn = "8h" } = {}) {
  return jwt.sign({ role: linh.role }, secret, { algorithm, expiresIn, subject: linh.id });
}

async function assertProfileDenied(t, token) {
  const { api } = await startApp(t);
  const refused = await api(token)("/auth/me");
  assert.equal(refused.status, 401);
  assert.deepEqual(refused.body, unauthenticated);

  const accepted = await api(signFixture())("/auth/me");
  assert.equal(accepted.status, 200, "A valid JWT must reach the mounted profile handler");
  assert.deepEqual(accepted.body, { user: linh });
}

test("JWT no token gets 401", async (t) => {
  await assertProfileDenied(t);
});

test("JWT alg none is refused", async (t) => {
  await assertProfileDenied(t, signFixture({ secret: null, algorithm: "none" }));
});

test("JWT token signed with another secret", async (t) => {
  await assertProfileDenied(t, signFixture({ secret: randomBytes(32) }));
});

test("JWT expired token", async (t) => {
  await assertProfileDenied(t, signFixture({ expiresIn: -60 }));
});

test("JWT edited payload", async (t) => {
  const [header, payload, signature] = signFixture().split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  const edited = Buffer.from(JSON.stringify({ ...claims, role: "admin" })).toString("base64url");
  await assertProfileDenied(t, `${header}.${edited}.${signature}`);
});

test("JWT wrong password and unknown email answer the same", async (t) => {
  const { api } = await startApp(t);
  const signIn = (email, password) =>
    api()("/auth/login", { method: "POST", body: { email, password } });
  const wrongPassword = await signIn(linh.email, "wrong-password");
  const unknownEmail = await signIn("unknown@gradstudio.test", "wrong-password");
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.deepEqual(wrongPassword.body, {
    error: { code: "UNAUTHORIZED", message: "Invalid email or password" },
  });
  assert.deepEqual(unknownEmail.body, wrongPassword.body);

  const signedIn = await signIn(linh.email, "linh-demo");
  assert.equal(signedIn.status, 200, "Correct credentials must reach the mounted sign-in handler");
  assert.deepEqual(signedIn.body.user, linh);
  const claims = jwt.verify(signedIn.body.token, JWT_SECRET, { algorithms: ["HS256"] });
  assert.equal(claims.sub, linh.id);
  assert.equal(claims.role, linh.role);
  assert.equal(claims.exp - claims.iat, 8 * 60 * 60);
  const signedOut = await api(signedIn.body.token)("/auth/logout", { method: "POST" });
  assert.equal(signedOut.status, 200);
  assert.deepEqual(signedOut.body, { success: true, message: "Logged out successfully" });
});

test("JWT role comes from the token", async (t) => {
  const router = Router();
  router.post("/role-check", requireAuth, requireRole("admin"), (req, res) => {
    res.json({ role: req.auth.role });
  });
  const { api, login } = await startApp(t, router);
  const roleCheck = (token, role) => api(token)("/role-check", { method: "POST", body: { role } });

  const refused = await roleCheck(signFixture(), "admin");
  assert.equal(refused.status, 403, "A verified customer token must be denied by the role guard");
  assert.equal(refused.body.error.code, "FORBIDDEN");

  const admin = await roleCheck(await login("thao"), "customer");
  assert.equal(
    admin.status,
    200,
    "A verified admin token must reach the mounted role-check handler",
  );
  assert.deepEqual(admin.body, { role: "admin" });

  const customer = await api()("/auth/login", {
    method: "POST",
    body: { email: "linh", password: "linh-demo", role: "admin" },
  });
  assert.equal(customer.status, 200);
  assert.equal(customer.body.user.role, "customer");
  const profile = await api(customer.body.token)("/auth/me");
  assert.equal(profile.status, 200);
  assert.deepEqual(profile.body, { user: linh });
});
