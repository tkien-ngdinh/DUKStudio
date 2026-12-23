"use strict";

const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const bcrypt = require("bcryptjs");
const { now } = require("../src/config/clock");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

const accountsPath = "/admin/accounts";
const settingsPath = "/admin/settings";
const adminInput = { name: "Admin Nam", email: "nam@gradstudio.test", password: "nam-demo" };
const newSettings = { openingHours: "07:30 - 20:00", reminderHoursBefore: 48 };
const initialSettings = { openingHours: "08:00 - 19:00", reminderHoursBefore: 24 };
const forbidden = {
  error: { code: "FORBIDDEN", message: "Access denied. Superadmin role required" },
};
const duplicate = {
  error: { code: "CONFLICT", message: "An administrator account with this email already exists" },
};

beforeEach(() => resetDb());

test("G11 lists only administrator accounts and exposes only the public account fields", async (t) => {
  const { api, login } = await startApp(t);
  const result = await api(await login("superadmin"))(accountsPath);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    accounts: [
      {
        id: "u-thao",
        name: "Admin Thảo",
        email: "thao@gradstudio.test",
        role: "admin",
        createdAt: "2026-10-01T08:00:00.000Z",
      },
    ],
  });
});

test("G11 creates an administrator who can sign in and persists only the server-assigned role", async (t) => {
  const { api, login } = await startApp(t);
  const request = api(await login("superadmin"));
  const result = await request(accountsPath, {
    method: "POST",
    body: {
      ...adminInput,
      name: "  Admin Nam ",
      email: " Nam@GradStudio.Test ",
      role: "superadmin",
    },
  });
  assert.equal(result.status, 201);
  const account = result.body.account;
  assert.equal(typeof account.id, "string");
  assert.ok(account.id);
  assert.ok(Number.isFinite(Date.parse(account.createdAt)));
  assert.deepEqual(result.body, {
    account: {
      id: account.id,
      name: adminInput.name,
      email: adminInput.email,
      role: "admin",
      createdAt: account.createdAt,
    },
  });

  const { rows } = await pool.query("SELECT password_hash FROM users WHERE id = $1", [account.id]);
  assert.notEqual(rows[0].password_hash, adminInput.password);
  assert.equal(await bcrypt.compare(adminInput.password, rows[0].password_hash), true);
  const restartedApp = await startApp(t);
  const adminToken = await restartedApp.login(adminInput.email, adminInput.password);
  const profile = await restartedApp.api(adminToken)("/auth/me");
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.role, "admin");
  assert.equal(profile.body.user.id, account.id);
  const listing = await restartedApp.api(await restartedApp.login("superadmin"))(accountsPath);
  assert.equal(listing.status, 200);
  assert.ok(listing.body.accounts.some(({ id }) => id === account.id));
});

test("G11 returns field errors and rejects duplicate email addresses including concurrent requests", async (t) => {
  const { api, login } = await startApp(t);
  const request = api(await login("superadmin"));
  const post = (body) => request(accountsPath, { method: "POST", body });
  for (const body of [
    {},
    { name: "", email: "invalid-email", password: "123" },
    {
      name: 123,
      email: [],
      password: {},
    },
  ]) {
    const invalid = await post(body);
    assert.equal(invalid.status, 400);
    assert.deepEqual(invalid.body, {
      error: {
        code: "BAD_REQUEST",
        message: "Invalid administrator payload",
        fields: {
          name: "Admin name is required",
          email: "Valid email address is required",
          password: "Password must be at least 6 characters",
        },
      },
    });
  }

  for (const email of ["THAO@GRADSTUDIO.TEST", "linh@gradstudio.test"]) {
    const existing = await post({ ...adminInput, email });
    assert.equal(existing.status, 409);
    assert.deepEqual(existing.body, duplicate);
  }
  const outcomes = await Promise.all([
    post(adminInput),
    post({ ...adminInput, email: "NAM@GRADSTUDIO.TEST" }),
  ]);
  assert.deepEqual(outcomes.map(({ status }) => status).sort(), [201, 409]);
  assert.deepEqual(outcomes.find(({ status }) => status === 409).body, duplicate);

  const listing = await request(accountsPath);
  assert.equal(listing.status, 200);
  assert.equal(listing.body.accounts.filter(({ email }) => email === adminInput.email).length, 1);
});

test("G11 returns the seed settings and persists updates for a new app and the daily schedule", async (t) => {
  const { api, login } = await startApp(t);
  const request = api(await login("superadmin"));
  const initial = await request(settingsPath);
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body, { settings: initialSettings });

  const earliest = now().getTime();
  const update = await request(settingsPath, { method: "PUT", body: newSettings });
  const latest = now().getTime();
  assert.equal(update.status, 200);
  const updatedAt = Date.parse(update.body.settings.updatedAt);
  assert.ok(earliest <= updatedAt && updatedAt <= latest);
  assert.deepEqual(update.body, {
    settings: { ...newSettings, updatedAt: new Date(updatedAt).toISOString() },
  });

  const restartedApp = await startApp(t);
  const saved = await restartedApp.api(await restartedApp.login("superadmin"))(settingsPath);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { settings: newSettings });
  const daily = await restartedApp.api(await restartedApp.login("thao"))(
    "/schedule?date=2026-10-24",
  );
  assert.equal(daily.status, 200);
  assert.deepEqual(daily.body.openingHours, { start: "07:30", end: "20:00" });
});

test("G11 rejects missing, invalid or out-of-range settings without changing the stored configuration", async (t) => {
  const { api, login } = await startApp(t);
  const request = api(await login("superadmin"));
  const put = (body) => request(settingsPath, { method: "PUT", body });
  for (const body of [{}, { openingHours: "", reminderHoursBefore: -5 }]) {
    const response = await put(body);
    assert.equal(response.status, 400);
    assert.deepEqual(response.body, {
      error: {
        code: "BAD_REQUEST",
        message: "Invalid settings payload",
        fields: {
          openingHours: "Opening hours string is required",
          reminderHoursBefore: "Reminder hours must be a positive integer",
        },
      },
    });
  }
  for (const openingHours of [8, "24:00 - 25:00", "20:00 - 07:30", "08:00 - 08:00"]) {
    const invalid = await put({ ...newSettings, openingHours });
    assert.equal(invalid.status, 400);
    assert.equal(typeof invalid.body.error.fields.openingHours, "string");
  }
  for (const reminderHoursBefore of ["48", 1.5, 2147483648]) {
    const invalid = await put({ ...newSettings, reminderHoursBefore });
    assert.equal(invalid.status, 400);
    assert.equal(typeof invalid.body.error.fields.reminderHoursBefore, "string");
  }
  const saved = await request(settingsPath);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { settings: initialSettings });
});

test("G11 requires a Superadmin token on all four routes and denies writes from other roles", async (t) => {
  const { api, login } = await startApp(t);
  const [superadmin, admin, customer, staff] = await Promise.all(
    ["superadmin", "thao", "linh", "tuan"].map((name) => login(name)),
  );
  const endpoints = [
    [accountsPath, { method: "GET" }, 200],
    [accountsPath, { method: "POST", body: adminInput }, 201],
    [settingsPath, { method: "GET" }, 200],
    [settingsPath, { method: "PUT", body: newSettings }, 200],
  ];

  for (const [path, options, expectedStatus] of endpoints) {
    const unauthenticated = await api()(path, options);
    assert.equal(unauthenticated.status, 401);
    for (const token of [admin, customer, staff]) {
      const denied = await api(token)(path, options);
      assert.equal(denied.status, 403);
      assert.deepEqual(denied.body, forbidden);
    }
    const allowed = await api(superadmin)(path, options);
    assert.equal(allowed.status, expectedStatus);
  }
});

test("G11 preserves the entire password when its UTF-8 encoding exceeds the bcrypt limit", async (t) => {
  const { api, login } = await startApp(t);
  const password = "ắ".repeat(24) + "tail";
  const created = await api(await login("superadmin"))(accountsPath, {
    method: "POST",
    body: { ...adminInput, password },
  });
  assert.equal(created.status, 201);
  await login(adminInput.email, password);
  const rejected = await api()("/auth/login", {
    method: "POST",
    body: { email: adminInput.email, password: "ắ".repeat(24) + "different-tail" },
  });
  assert.equal(rejected.status, 401);
});
