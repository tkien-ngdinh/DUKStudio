"use strict";

// Dummy settings, set before the app (and src/config/env.js) is loaded.
process.env.APP_NOW = "2026-10-23T14:00";
process.env.VNP_TMN_CODE = "TESTTMN1";
process.env.VNP_HASH_SECRET = "test-only-hash-secret";
process.env.VNP_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
process.env.VNP_RETURN_URL = "http://localhost:4173/thanh-toan/ket-qua";

const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const crypto = require("node:crypto");
const net = require("node:net");
const path = require("node:path");
const { beforeEach, describe, test } = require("node:test");
const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

const SERVER_DIR = path.resolve(__dirname, "..");
const MAIL_FROM = "GradStudio <no-reply@gradstudio.test>";
const LINH_EMAIL = "linh@gradstudio.test";

// GS-1024: make-up 2026-10-24 13:00 Vietnam time, so the reminder is due 24 hours earlier,
// 2026-10-23 13:00 Vietnam time (06:00Z).
const SLOT = {
  date: "2026-10-24",
  makeup: "13:00 - 14:00",
  shoot: "14:00 - 16:00",
  room: "Phòng B",
};
const DUE_ISO = "2026-10-23T06:00:00.000Z";
const NOT_YET_DUE = "2026-10-23T12:59";
const JUST_DUE = "2026-10-23T13:01";

// ---------------------------------------------------------------------------
// Booking and deposit setup, through the public API only.

function sign(params) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${encodeURIComponent(params[key]).replace(/%20/gu, "+")}`)
    .join("&");
  return crypto
    .createHmac("sha512", process.env.VNP_HASH_SECRET)
    .update(payload, "utf8")
    .digest("hex");
}

function signedReturn(payment) {
  const checkout = Object.fromEntries(new URL(payment.redirectUrl).searchParams);
  const params = {
    vnp_Amount: checkout.vnp_Amount,
    vnp_BankCode: "NCB",
    vnp_OrderInfo: checkout.vnp_OrderInfo,
    vnp_PayDate: checkout.vnp_CreateDate,
    vnp_ResponseCode: "00",
    vnp_TmnCode: checkout.vnp_TmnCode,
    vnp_TransactionNo: "14000001",
    vnp_TransactionStatus: "00",
    vnp_TxnRef: checkout.vnp_TxnRef,
  };
  return { ...params, vnp_SecureHash: sign(params) };
}

// Creates GS-1024 for Linh and pays its deposit, which creates the reminder (R4).
async function bookAndPayDeposit(t) {
  const { api, login } = await startApp(t);
  const [thao, linh, customer2, tuan] = await Promise.all([
    login("thao"),
    login("linh"),
    login("customer2"),
    login("tuan"),
  ]);

  const proposed = await api(thao)("/conversations/c-linh-06/propose-time", {
    method: "POST",
    body: SLOT,
  });
  assert.equal(proposed.status, 200, "setup: propose-time");
  const accepted = await api(linh)("/conversations/c-linh-06/respond-proposal", {
    method: "POST",
    body: { decision: "accept", proposalId: proposed.body.proposal.id },
  });
  assert.equal(accepted.status, 200, "setup: respond-proposal");
  const created = await api(thao)("/bookings", {
    method: "POST",
    body: { conversationId: "c-linh-06" },
  });
  assert.equal(created.status, 201, "setup: create booking");
  assert.equal(created.body.booking.id, "GS-1024");

  const deposit = await api(linh)("/payments/deposit", {
    method: "POST",
    body: { bookingId: "GS-1024", paymentMethod: "vnpay" },
  });
  assert.equal(deposit.status, 200, "setup: deposit");
  const paid = await api(linh)("/payments/vnpay/return", {
    method: "POST",
    body: signedReturn(deposit.body.payment),
  });
  assert.equal(paid.status, 200, "setup: signed deposit return");

  return { api, thao, linh, customer2, tuan };
}

async function reminderRow(code = "GS-1024") {
  const { rows } = await pool.query(
    `SELECT r.due_at, r.sent_at FROM reminders r JOIN bookings b ON b.id = r.booking_id
     WHERE b.code = $1`,
    [code],
  );
  assert.equal(rows.length, 1, `setup: ${code} has exactly one reminder row`);
  return rows[0];
}

// ---------------------------------------------------------------------------
// A local SMTP server that captures mail. No real mail is ever sent.

function decodeQuotedPrintable(text) {
  const clean = text.replace(/=\r?\n/gu, "");
  const bytes = [];
  for (let i = 0; i < clean.length; i += 1) {
    const hex = clean[i] === "=" ? clean.slice(i + 1, i + 3) : "";
    if (/^[0-9A-Fa-f]{2}$/u.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      i += 2;
    } else {
      bytes.push(...Buffer.from(clean[i], "utf8"));
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function messageText(raw) {
  const split = raw.search(/\r?\n\r?\n/u);
  const headers = raw.slice(0, split);
  const body = raw.slice(split).replace(/^\r?\n\r?\n/u, "");
  const encoding = /^Content-Transfer-Encoding:\s*(\S+)/imu.exec(headers)?.[1]?.toLowerCase();
  if (encoding === "base64")
    return Buffer.from(body.replace(/\s+/gu, ""), "base64").toString("utf8");
  if (encoding === "quoted-printable") return decodeQuotedPrintable(body);
  return body;
}

async function startSmtp(t, { rejectMessages = false } = {}) {
  const messages = [];
  const sockets = new Set();

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    socket.setEncoding("utf8");

    let buffer = "";
    let inData = false;
    let recipients = [];
    const reply = (line) => socket.write(`${line}\r\n`);

    function drain() {
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          const raw = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          if (rejectMessages) {
            reply("554 5.3.0 Message rejected by the test server");
          } else {
            messages.push({ to: recipients, raw, text: messageText(raw) });
            reply("250 2.0.0 Queued");
          }
          continue;
        }
        const newline = buffer.indexOf("\r\n");
        if (newline === -1) return;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") reply("250 localhost");
        else if (command === "MAIL") {
          recipients = [];
          reply("250 OK");
        } else if (command === "RCPT") {
          recipients.push(/<([^>]+)>/u.exec(line)?.[1]);
          reply("250 OK");
        } else if (command === "DATA") {
          inData = true;
          reply("354 End data with <CR><LF>.<CR><LF>");
        } else if (command === "QUIT") {
          reply("221 Bye");
          socket.end();
        } else reply("250 OK");
      }
    }

    reply("220 localhost ESMTP test server");
    socket.on("data", (chunk) => {
      buffer += chunk;
      drain();
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  );

  return { port: server.address().port, messages };
}

// A port nothing listens on, to simulate an unreachable SMTP server.
async function closedPort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// Runs the reminder command as its own process, as `npm run reminders` does. The story clock
// is passed through APP_NOW, which is also what lets a test prove that Date.now() is not used.
function runReminders({ appNow = process.env.APP_NOW, smtpPort }) {
  const env = {
    ...process.env,
    APP_NOW: appNow,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtpPort),
    SMTP_USER: "",
    SMTP_PASS: "",
    MAIL_FROM,
  };
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ["scripts/reminders.js"],
      { cwd: SERVER_DIR, env, timeout: 30_000 },
      (error, stdout, stderr) => resolve({ code: error ? (error.code ?? 1) : 0, stdout, stderr }),
    );
  });
}

function assertReminderMail(message) {
  assert.deepEqual(message.to, [LINH_EMAIL]);
  assert.match(message.raw, /GS-1024/u, "the subject or body names the booking code");
  assert.match(message.text, /GS-1024/u, "the body names the booking code");
  assert.match(message.text, /13:00/u, "the body names the time");
  assert.match(message.text, /24\/10|2026-10-24/u, "the body names the date");
  assert.match(message.text, /Phòng B/u, "the body names the place");
}

// ---------------------------------------------------------------------------

describe("R9 appointment reminders (npm run reminders)", () => {
  beforeEach(async () => {
    await resetDb();
  });

  test("R9 running reminders sends the due reminder once", async (t) => {
    await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);
    assert.equal((await reminderRow()).sent_at, null, "setup: nothing sent yet");
    assert.equal((await reminderRow()).due_at.toISOString(), DUE_ISO);

    const run = await runReminders({ smtpPort: smtp.port });

    assert.equal(run.code, 0, run.stderr);
    assert.equal(smtp.messages.length, 1, "exactly one reminder mail");
    assertReminderMail(smtp.messages[0]);
    assert.notEqual((await reminderRow()).sent_at, null, "sent_at is set");
  });

  test("R9 running reminders twice sends once", async (t) => {
    await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);

    const first = await runReminders({ smtpPort: smtp.port });
    assert.equal(first.code, 0, first.stderr);
    assert.equal(smtp.messages.length, 1, "the first run sends the reminder");
    const sentAt = (await reminderRow()).sent_at;
    assert.notEqual(sentAt, null);

    const second = await runReminders({ smtpPort: smtp.port });

    assert.equal(second.code, 0, second.stderr);
    assert.equal(smtp.messages.length, 1, "the second run sends nothing more");
    assert.deepEqual((await reminderRow()).sent_at, sentAt, "sent_at is not rewritten");
  });

  test("R9 a reminder that is not due yet by APP_NOW is not sent", async (t) => {
    await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);

    // The real clock is long past 2026-10-23, so only APP_NOW can keep this one back.
    const early = await runReminders({ appNow: NOT_YET_DUE, smtpPort: smtp.port });

    assert.equal(early.code, 0, early.stderr);
    assert.equal(smtp.messages.length, 0, "one minute before the due time nothing is sent");
    assert.equal((await reminderRow()).sent_at, null, "sent_at stays unset");

    // The same reminder goes out once APP_NOW passes its due time.
    const due = await runReminders({ appNow: JUST_DUE, smtpPort: smtp.port });

    assert.equal(due.code, 0, due.stderr);
    assert.equal(smtp.messages.length, 1);
    assertReminderMail(smtp.messages[0]);
    assert.notEqual((await reminderRow()).sent_at, null);
  });

  test("R9 cancelled booking gets none", async (t) => {
    const { api, thao, linh } = await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);

    const cancelled = await api(thao)("/bookings/GS-1024", {
      method: "PATCH",
      body: { status: "Đã hủy", cancelReason: "Khách báo bận việc gia đình." },
    });
    assert.equal(cancelled.status, 200, "setup: cancel GS-1024");

    // Cancelling removes the unsent reminder, so the customer sees none.
    const afterCancel = await api(linh)("/reminders");
    assert.equal(afterCancel.status, 200);
    assert.deepEqual(afterCancel.body, { reminders: [] });

    // Even a leftover due reminder row of a cancelled booking must not be sent or shown.
    await pool.query(
      `INSERT INTO reminders (booking_id, due_at)
       SELECT id, $1::timestamptz FROM bookings WHERE code = 'GS-1024'
       ON CONFLICT (booking_id) DO UPDATE SET due_at = EXCLUDED.due_at, sent_at = NULL`,
      [DUE_ISO],
    );

    const run = await runReminders({ smtpPort: smtp.port });

    assert.equal(run.code, 0, run.stderr);
    assert.equal(smtp.messages.length, 0, "no mail for a cancelled booking");
    assert.equal((await reminderRow()).sent_at, null, "sent_at stays unset");
    assert.deepEqual((await api(linh)("/reminders")).body, { reminders: [] });

    // Control: the same row is sent as soon as the booking is not cancelled.
    await pool.query("UPDATE bookings SET status = 'Đã đặt lịch' WHERE code = 'GS-1024'");
    const control = await runReminders({ smtpPort: smtp.port });

    assert.equal(control.code, 0, control.stderr);
    assert.equal(smtp.messages.length, 1, "only the cancellation kept the mail back");
    assertReminderMail(smtp.messages[0]);
  });

  test("R9 GET /api/reminders shows the customer the same reminder", async (t) => {
    const { api, linh, customer2, tuan } = await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);

    const before = await api(linh)("/reminders");
    assert.equal(before.status, 200);
    assert.equal(before.body.reminders.length, 1);
    const [reminder] = before.body.reminders;
    assert.equal(reminder.id, "rem-1024-1");
    assert.equal(reminder.bookingId, "GS-1024");
    assert.equal(reminder.customerId, "u-linh");
    assert.equal(typeof reminder.title, "string");
    assert.equal(Date.parse(reminder.sendAt), Date.parse(DUE_ISO));
    assert.deepEqual(reminder.channels, ["E-mail", "Trong ứng dụng"]);
    assert.equal(reminder.emailStatus, "Chờ gửi");

    // After the command has sent it, the customer sees the same reminder with a new status.
    const run = await runReminders({ smtpPort: smtp.port });
    assert.equal(run.code, 0, run.stderr);
    assert.equal(smtp.messages.length, 1);

    const after = await api(linh)("/reminders");
    assert.equal(after.status, 200);
    assert.equal(after.body.reminders.length, 1);
    assert.equal(after.body.reminders[0].id, reminder.id);
    assert.equal(after.body.reminders[0].bookingId, "GS-1024");
    assert.equal(Date.parse(after.body.reminders[0].sendAt), Date.parse(DUE_ISO));
    assert.equal(typeof after.body.reminders[0].emailStatus, "string");
    assert.notEqual(
      after.body.reminders[0].emailStatus,
      "Chờ gửi",
      "the status moves on once sent",
    );

    // Another customer does not see Linh's reminder.
    const other = await api(customer2)("/reminders");
    assert.equal(other.status, 200);
    assert.deepEqual(other.body, { reminders: [] });

    // Staff are refused, and a request without a token is unauthorised.
    const staff = await api(tuan)("/reminders");
    assert.equal(staff.status, 403);
    assert.equal(staff.body.error.code, "FORBIDDEN");

    const anonymous = await api()("/reminders");
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.error.code, "UNAUTHORIZED");
  });

  test("R9 an SMTP port outside 1-65535 is refused even when nothing is due", async (t) => {
    await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);

    // A valid port with nothing due is a clean run.
    const clean = await runReminders({ appNow: NOT_YET_DUE, smtpPort: smtp.port });
    assert.equal(clean.code, 0, clean.stderr);

    for (const badPort of [0, 65536, 70000]) {
      const run = await runReminders({ appNow: NOT_YET_DUE, smtpPort: badPort });

      assert.equal(run.code, 1, `SMTP_PORT=${badPort} must be refused`);
      assert.match(run.stderr, /SMTP_PORT/u);
    }
    assert.equal(smtp.messages.length, 0);
    assert.equal((await reminderRow()).sent_at, null);
  });

  test("R9 a mail failure leaves sent_at unset so the reminder is retried", async (t) => {
    await bookAndPayDeposit(t);
    const rejecting = await startSmtp(t, { rejectMessages: true });
    const unreachablePort = await closedPort();

    await runReminders({ smtpPort: rejecting.port });
    assert.equal(rejecting.messages.length, 0);
    assert.equal((await reminderRow()).sent_at, null, "an SMTP rejection does not mark it sent");

    await runReminders({ smtpPort: unreachablePort });
    assert.equal(
      (await reminderRow()).sent_at,
      null,
      "an unreachable SMTP server does not mark it sent",
    );

    // The reminder is not lost: the next run with a working server sends it.
    const working = await startSmtp(t);
    const retry = await runReminders({ smtpPort: working.port });

    assert.equal(retry.code, 0, retry.stderr);
    assert.equal(working.messages.length, 1, "the failed reminder is retried");
    assertReminderMail(working.messages[0]);
    assert.notEqual((await reminderRow()).sent_at, null);
  });

  test("R9 rescheduling after the reminder was sent reminds the customer of the new date", async (t) => {
    const { api, thao, linh } = await bookAndPayDeposit(t);
    const smtp = await startSmtp(t);
    const reschedule = (date, time) =>
      api(thao)("/bookings/GS-1024", { method: "PATCH", body: { date, time } });
    const emailStatus = async () => (await api(linh)("/reminders")).body.reminders[0].emailStatus;

    const first = await runReminders({ smtpPort: smtp.port });
    assert.equal(first.code, 0, first.stderr);
    assert.equal(smtp.messages.length, 1, "setup: the reminder for 24/10 was sent");
    const sentAt = (await reminderRow()).sent_at;

    // A refused move and a move to the same time change nothing, so nothing is sent again.
    assert.equal((await reschedule("2026-10-24", "09:00")).status, 409);
    assert.equal((await reschedule("2026-10-24", "14:00")).status, 200);
    assert.deepEqual((await reminderRow()).sent_at, sentAt, "an unchanged time stays sent");
    assert.equal(await emailStatus(), "Đã gửi");

    // Make-up on 26/10 starts at 09:00, so the new reminder is due on 25/10 at 09:00.
    assert.equal((await reschedule("2026-10-26", "10:00")).status, 200);
    assert.equal((await reminderRow()).due_at.toISOString(), "2026-10-25T02:00:00.000Z");
    assert.equal(await emailStatus(), "Chờ gửi", "the new date has not been reminded yet");

    const early = await runReminders({ appNow: "2026-10-25T08:59", smtpPort: smtp.port });
    assert.equal(early.code, 0, early.stderr);
    assert.equal(smtp.messages.length, 1, "nothing is sent before the new due time");

    const due = await runReminders({ appNow: "2026-10-25T09:00", smtpPort: smtp.port });
    assert.equal(due.code, 0, due.stderr);
    assert.equal(smtp.messages.length, 2, "the new date gets its own reminder");
    assert.match(smtp.messages[1].text, /26\/10\/2026/u, "the mail names the new date");
    assert.match(smtp.messages[1].text, /09:00/u, "the mail names the new time");
    assert.equal(await emailStatus(), "Đã gửi");

    const again = await runReminders({ appNow: "2026-10-25T09:01", smtpPort: smtp.port });
    assert.equal(again.code, 0, again.stderr);
    assert.equal(smtp.messages.length, 2, "the new reminder is sent only once");
  });
});
