"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { resetDb, startApp } = require("./helpers");

const graduation = "svc-tot-nghiep";
const catalogPath = (service) => `/catalog?${new URLSearchParams({ service })}`;
const ids = (items) => items.map(({ id }) => id).sort();

before(() => resetDb());

test("catalog lists the seeded public offerings and integer VND amounts without a token", async (t) => {
  const { api } = await startApp(t);
  const response = await api()("/catalog");
  assert.equal(response.status, 200, "The public catalog must be reachable without a token");

  const { services, extras, accessories, samplePhotos, reviews } = response.body;
  assert.deepEqual(ids(services), ["svc-chan-dung", "svc-ky-yeu", graduation]);
  assert.equal(extras.length, 4);
  for (const extra of extras) assert.deepEqual(Object.keys(extra).sort(), ["id", "name"]);
  assert.equal(accessories.length, 3);
  assert.equal(samplePhotos.length, 3);
  assert.equal(reviews.length, 5);

  const service = services.find(({ id }) => id === graduation);
  const premium = service.packages.find(({ id }) => id === "pkg-tn-premium");
  assert.equal(service.startingPrice, 1_200_000);
  assert.equal(premium.durationHours, 2);
  assert.equal(premium.editedPhotos, 30);
  assert.equal(premium.price, 1_800_000);
  assert.equal(premium.deposit30, 540_000);
  assert.equal(premium.remaining70, 1_260_000);

  const yearbook = services.find(({ id }) => id === "svc-ky-yeu");
  assert.equal(yearbook.unit, "người");
  assert.equal(yearbook.startingPrice, 350_000);
});

test("catalog filters related data and retains global extras and accessories", async (t) => {
  const { api } = await startApp(t);
  const full = await api()("/catalog");
  const filtered = await api()(catalogPath(graduation));
  assert.equal(full.status, 200);
  assert.equal(filtered.status, 200);
  assert.deepEqual(
    filtered.body.services,
    full.body.services.filter(({ id }) => id === graduation),
  );
  assert.deepEqual(filtered.body.extras, full.body.extras);
  assert.deepEqual(filtered.body.accessories, full.body.accessories);
  assert.deepEqual(
    filtered.body.samplePhotos.map(({ id, category }) => ({ id, category })),
    [{ id: "sp-02", category: "s-tot-nghiep" }],
  );
  assert.deepEqual(ids(filtered.body.reviews), ["rev-01", "rv-01", "rv-02"]);
});

test("catalog reports invalid, empty and repeated service filters as field errors", async (t) => {
  const { api } = await startApp(t);
  const get = api();
  const normal = await get(catalogPath(graduation));
  assert.equal(normal.status, 200);

  const unknown = await get(catalogPath("invalid-service"));
  assert.equal(unknown.status, 400);
  assert.deepEqual(unknown.body, {
    error: {
      code: "BAD_REQUEST",
      message: "Invalid catalog filter parameter",
      fields: { service: "Service 'invalid-service' does not exist" },
    },
  });

  const repeated = new URLSearchParams([
    ["service", graduation],
    ["service", "svc-ky-yeu"],
  ]);
  for (const path of [catalogPath(""), `/catalog?${repeated}`]) {
    const response = await get(path);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "BAD_REQUEST");
    assert.equal(typeof response.body.error.fields.service, "string");
  }
});
