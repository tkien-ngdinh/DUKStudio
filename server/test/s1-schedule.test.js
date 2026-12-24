"use strict";

const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");
const { resetDb, startApp } = require("./helpers");

const seedDay = "2026-10-24";
const otherDay = "2026-10-25";
const schedulePath = (date) => `/schedule?${new URLSearchParams({ date })}`;

beforeEach(() => resetDb());

test("S1 daily schedule rejects ambiguous, invalid and SQL-shaped dates", async (t) => {
  const { api, login } = await startApp(t);
  const get = api(await login("thao"));
  const valid = await get(schedulePath(seedDay));
  assert.equal(valid.status, 200);
  assert.equal(valid.body.date, seedDay);
  const repeated = new URLSearchParams([
    ["date", seedDay],
    ["date", otherDay],
  ]);
  const paths = [
    "/schedule",
    `/schedule?${repeated}`,
    ...["", "2026-02-30", "2026-2-4", "0000-01-01", "' OR '1'='1", "'; DROP TABLE users; --"].map(
      schedulePath,
    ),
  ];

  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status, 400);
    assert.deepEqual(response.body, {
      error: {
        code: "BAD_REQUEST",
        message: "Invalid schedule query",
        fields: { date: "Date is required in format YYYY-MM-DD" },
      },
    });
  }

  assert.deepEqual((await get(schedulePath(seedDay))).body, valid.body);
  assert.equal((await api(await login("thao"))("/auth/me")).status, 200);
});
