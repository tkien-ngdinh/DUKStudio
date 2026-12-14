'use strict';

const assert = require('node:assert/strict');
const { before, test } = require('node:test');
const { resetDb, startApp } = require('./helpers');

before(() => resetDb());

test('S3 a cross-origin profile request gets no wildcard or reflected origin', async (t) => {
  const { api, login } = await startApp(t);
  const getProfile = api(await login('linh'));
  const origin = 'http://attacker.example';

  const ordinary = await getProfile('/auth/me');
  assert.equal(ordinary.status, 200);
  assert.equal(ordinary.body.user.id, 'u-linh');

  const crossOrigin = await getProfile('/auth/me', { headers: { Origin: origin } });
  assert.equal(crossOrigin.status, 200);
  assert.deepEqual(crossOrigin.body, ordinary.body);
  const allowedOrigin = crossOrigin.headers.get('access-control-allow-origin');
  assert.notEqual(allowedOrigin, '*');
  assert.notEqual(allowedOrigin, origin);
});
