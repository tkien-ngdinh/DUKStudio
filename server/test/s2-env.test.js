"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const configPath = require.resolve("../src/config/env");

function loadConfig(env) {
  const result = spawnSync(
    process.execPath,
    ["-e", 'require(process.argv[1]); console.log("configuration loaded");', configPath],
    { env, encoding: "utf8", timeout: 5000 },
  );

  assert.ifError(result.error);
  return result;
}

test("S2 loads configuration when JWT_SECRET is set", () => {
  const result = loadConfig({ JWT_SECRET: "test-only-config-value" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "configuration loaded");
});

test("S2 refuses to load configuration without JWT_SECRET", () => {
  const result = loadConfig({});

  assert.equal(
    result.status,
    1,
    "Expected configuration to stop with exit code 1 without JWT_SECRET",
  );
  assert.match(result.stderr, /\bJWT_SECRET\b/u);
  assert.equal(result.stdout, "");
});
