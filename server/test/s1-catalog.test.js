"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { resetDb, startApp } = require("./helpers");

const catalogPath = (service) => `/catalog?${new URLSearchParams({ service })}`;
const fixtures = ["' OR '1'='1", "'; DROP TABLE users; --"];

before(() => resetDb());

test("S1 catalog rejects SQL-shaped service filters and leaves valid responses intact", async (t) => {
  const { api, login } = await startApp(t);
  const get = api();
  const fullBefore = await get("/catalog");
  const validPath = catalogPath("svc-tot-nghiep");
  const filteredBefore = await get(validPath);
  assert.equal(fullBefore.status, 200, "The public catalog must be mounted");
  assert.equal(filteredBefore.status, 200, "A real service filter must be accepted");
  assert.deepEqual(
    filteredBefore.body.services.map(({ id }) => id),
    ["svc-tot-nghiep"],
  );

  for (const input of fixtures) {
    const response = await get(catalogPath(input));
    assert.equal(response.status, 400);
    assert.deepEqual(Object.keys(response.body), ["error"]);
    assert.equal(response.body.error.code, "BAD_REQUEST");
    assert.equal(typeof response.body.error.fields.service, "string");
  }

  const fullAfter = await get("/catalog");
  const filteredAfter = await get(validPath);
  const token = await login("linh");
  assert.equal(fullAfter.status, 200);
  assert.deepEqual(fullAfter.body, fullBefore.body);
  assert.equal(filteredAfter.status, 200);
  assert.deepEqual(filteredAfter.body, filteredBefore.body);
  assert.equal((await api(token)("/auth/me")).status, 200);
});
