"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const configPath = require.resolve("../src/config/env");

function loadPort(port) {
  const env = { JWT_SECRET: "test-only-config-value" };
  if (port !== undefined) env.PORT = port;

  const result = spawnSync(
    process.execPath,
    ["-e", "console.log(require(process.argv[1]).PORT);", configPath],
    { env, encoding: "utf8", timeout: 5000 },
  );

  assert.ifError(result.error);
  return result;
}

test("PORT defaults to 3001", () => {
  const result = loadPort();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "3001");
});

test("PORT accepts explicit TCP ports including 0 for an ephemeral listener", () => {
  for (const port of ["0", "8080", "65535"]) {
    const result = loadPort(port);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), port);
  }
});

test("PORT refuses invalid values before starting the server", () => {
  for (const port of ["abc", " ", "-1", "1.5", "1e3", "65536"]) {
    const result = loadPort(port);
    assert.equal(result.status, 1, `Expected configuration to reject PORT=${JSON.stringify(port)}`);
    assert.match(result.stderr, /\bPORT\b.*\b65535\b/u);
    assert.equal(result.stdout, "");
  }
});
