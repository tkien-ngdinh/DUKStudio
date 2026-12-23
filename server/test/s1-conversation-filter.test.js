"use strict";

const assert = require("node:assert/strict");
const { before, test } = require("node:test");
const { resetDb, startApp } = require("./helpers");

before(() => resetDb());

test("S1 conversation status rejects SQL-shaped input and preserves customer scope", async (t) => {
  const { api, login } = await startApp(t);
  const [admin, customer] = await Promise.all([login("thao"), login("linh")]);
  const list = (token, status) => api(token)(`/conversations?${new URLSearchParams({ status })}`);

  async function assertConversationIds(token, status, expectedIds) {
    const response = await list(token, status);
    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.conversations.map((conversation) => conversation.id),
      expectedIds,
    );
    for (const conversation of response.body.conversations) {
      assert.equal(conversation.status, status);
    }
  }

  await assertConversationIds(admin, "Chưa trả lời", ["c-customer2-01"]);
  await assertConversationIds(customer, "Đang tư vấn", ["c-linh-06"]);
  await assertConversationIds(customer, "Chưa trả lời", []);

  for (const token of [admin, customer]) {
    for (const status of ["' OR '1'='1", "'; DROP TABLE users; --"]) {
      const response = await list(token, status);
      assert.equal(response.status, 400);
      assert.deepEqual(response.body, {
        error: {
          code: "BAD_REQUEST",
          message: "Invalid status filter",
          fields: { status: "Invalid conversation status" },
        },
      });
    }
  }

  await assertConversationIds(admin, "Chưa trả lời", ["c-customer2-01"]);
  await assertConversationIds(customer, "Đang tư vấn", ["c-linh-06"]);
});
