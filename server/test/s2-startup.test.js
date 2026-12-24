"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const entryPoint = require.resolve("../src/server");
const cases = [
  { name: "absent", secretEnv: {} },
  { name: "blank", secretEnv: { JWT_SECRET: "   " } },
];

for (const { name, secretEnv } of cases) {
  test(`S2 server entry point stops when JWT_SECRET is ${name}`, () => {
    // Supply an isolated environment and load no developer env file.
    const result = spawnSync(process.execPath, [entryPoint], {
      env: {
        PORT: "0",
        DATABASE_URL: "postgresql://127.0.0.1:1/unused",
        ...secretEnv,
      },
      encoding: "utf8",
      timeout: 5000,
    });

    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /\bJWT_SECRET is required\b/u);
    assert.equal(result.stdout.trim(), "");
  });
}
