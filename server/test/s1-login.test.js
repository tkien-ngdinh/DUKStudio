'use strict';

const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const pool = require('../src/db/pool');
const { resetDb, startApp } = require('./helpers');

const loginError = {
  error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
};

const fixtures = [
  { name: 'a quoted SQL condition', value: "' OR '1'='1" },
  { name: 'a SQL statement separator', value: "'; DROP TABLE users; --" },
];

before(() => resetDb());

async function readAccounts() {
  const { rows } = await pool.query('SELECT id, username, email, role FROM users ORDER BY id');
  return rows;
}

for (const { name, value } of fixtures) {
  test(`S1 sign-in rejects ${name} in either credential`, async (t) => {
    const { api, login } = await startApp(t);
    const signIn = (body) => api()('/auth/login', { method: 'POST', body });
    const beforeAttempt = await readAccounts();
    assert.equal(beforeAttempt.length, 7);

    const invalidCredentials = [
      { email: value, password: 'linh-demo' },
      { email: 'linh', password: value },
    ];

    for (const body of invalidCredentials) {
      const refused = await signIn(body);
      assert.equal(refused.status, 401);
      assert.deepEqual(refused.body, loginError);
    }

    assert.deepEqual(await readAccounts(), beforeAttempt);
    const token = await login('linh');
    const profile = await api(token)('/auth/me');
    assert.equal(profile.status, 200);
    assert.equal(profile.body.user.id, 'u-linh');
  });
}
