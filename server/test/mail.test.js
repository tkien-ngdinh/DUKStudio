'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const mail = require('../src/services/mail');

const config = {
  host: '127.0.0.1',
  port: 1025,
  user: '',
  pass: '',
  from: 'GradStudio <no-reply@gradstudio.test>',
};

const booking = { code: 'GS-1024', date: '2026-10-24', time: '13:00', place: 'Phòng B' };

function fakeTransport() {
  const calls = { factory: [], sent: [] };
  const createTransport = (options) => {
    calls.factory.push(options);
    return { sendMail: async (message) => { calls.sent.push(message); return { messageId: 'test-id' }; } };
  };
  return { calls, createTransport };
}

test('R9 sendReminderEmail builds the transport from the SMTP settings passed in', async () => {
  const { calls, createTransport } = fakeTransport();

  await mail.sendReminderEmail({ config, createTransport, to: 'linh@example.test', booking });

  assert.equal(calls.factory.length, 1);
  assert.equal(calls.factory[0].host, '127.0.0.1');
  assert.equal(calls.factory[0].port, 1025);
  assert.equal(calls.factory[0].auth, undefined);
  assert.equal(calls.sent.length, 1);

  const { calls: authCalls, createTransport: authTransport } = fakeTransport();
  await mail.sendReminderEmail({
    config: { ...config, user: 'smtp-user', pass: 'smtp-pass' },
    createTransport: authTransport,
    to: 'linh@example.test',
    booking,
  });
  assert.deepEqual(authCalls.factory[0].auth, { user: 'smtp-user', pass: 'smtp-pass' });
});

test('R9 sendReminderEmail message names the booking code, time and place', async () => {
  const { calls, createTransport } = fakeTransport();

  await mail.sendReminderEmail({ config, createTransport, to: 'linh@example.test', booking });

  const [message] = calls.sent;
  assert.equal(message.from, config.from);
  assert.equal(message.to, 'linh@example.test');
  assert.match(message.subject, /GS-1024/u);
  assert.match(message.text, /GS-1024/u);
  assert.match(message.text, /13:00/u);
  assert.match(message.text, /Phòng B/u);
});

test('R9 sendReminderEmail rejects when the transport fails', async () => {
  const failing = () => ({ sendMail: async () => { throw new Error('smtp down'); } });
  const { createTransport } = fakeTransport();

  await assert.doesNotReject(mail.sendReminderEmail({ config, createTransport, to: 'linh@example.test', booking }));
  await assert.rejects(
    mail.sendReminderEmail({ config, createTransport: failing, to: 'linh@example.test', booking }),
    /smtp down/u,
  );
});
