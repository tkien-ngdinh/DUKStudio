"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after } = require("node:test");
const { seedDatabase } = require("../../scripts/seed");
const { createApp } = require("../../src/app");
const pool = require("../../src/db/pool");

after(() => pool.end());

// DATABASE_URL must select a disposable database. The canonical seed resets its data.
function resetDb() {
  return seedDatabase(pool);
}

async function startApp(t, apiRouter) {
  const server = createApp(apiRouter).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );

  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  function api(token) {
    return async (path, { method = "GET", body, headers } = {}) => {
      const requestHeaders = new Headers(headers);
      if (token) requestHeaders.set("Authorization", `Bearer ${token}`);

      const isJson = body !== undefined && !(body instanceof FormData);
      if (isJson && !requestHeaders.has("Content-Type")) {
        requestHeaders.set("Content-Type", "application/json");
      }
      const payload = isJson && typeof body !== "string" ? JSON.stringify(body) : body;
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: requestHeaders,
        body: payload,
        redirect: "manual",
      });
      const contentType = response.headers.get("Content-Type") ?? "";
      const data = contentType.startsWith("application/json")
        ? await response.json()
        : Buffer.from(await response.arrayBuffer());

      return { status: response.status, headers: response.headers, body: data };
    };
  }

  async function login(name, password = `${name}-demo`) {
    const response = await api()("/auth/login", {
      method: "POST",
      body: { email: name, password },
    });
    assert.equal(response.status, 200, `Expected demo sign-in to succeed for ${name}`);
    assert.equal(typeof response.body.token, "string");
    assert.ok(response.body.token.length > 0);
    return response.body.token;
  }

  return { api, login };
}

module.exports = { resetDb, startApp };
