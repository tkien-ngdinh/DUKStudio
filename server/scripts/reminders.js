"use strict";

// `npm run reminders`: sends every appointment reminder that is due at APP_NOW (R9).
const clock = require("../src/config/clock");
const env = require("../src/config/env");
const pool = require("../src/db/pool");
const { dispatchDueReminders } = require("../src/services/reminder");

function smtpConfig() {
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM,
  };
}

async function main() {
  const config = smtpConfig();
  const validPort = Number.isInteger(config.port) && config.port >= 1 && config.port <= 65535;
  if (!config.host?.trim() || !validPort || !config.from?.trim()) {
    console.error("SMTP_HOST, SMTP_PORT (1-65535) and MAIL_FROM are required to send reminders.");
    return 1;
  }

  try {
    const { sent, failed } = await dispatchDueReminders({
      pool,
      now: clock.now(),
      config,
      log: (line) => console.log(line),
    });
    console.log(`Reminders sent: ${sent}. Failed: ${failed}.`);
    return failed > 0 ? 1 : 0;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`Reminder run failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}

module.exports = { main };
