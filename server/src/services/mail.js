"use strict";

function isNonBlankString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validate(config, to, booking) {
  if (!isNonBlankString(config?.host))
    throw new TypeError("config.host must be a non-empty string.");
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new TypeError("config.port must be an integer from 1 to 65535.");
  }
  if (!isNonBlankString(config.from))
    throw new TypeError("config.from must be a non-empty string.");
  if (!isNonBlankString(to)) throw new TypeError("to must be a non-empty string.");
  for (const key of ["code", "date", "time", "place"]) {
    if (!isNonBlankString(booking?.[key]))
      throw new TypeError(`booking.${key} must be a non-empty string.`);
  }
}

async function sendReminderEmail({
  config,
  to,
  booking,
  createTransport = require("nodemailer").createTransport,
}) {
  validate(config, to, booking);

  // Port 465 is implicit TLS; Mailpit (1025) and STARTTLS (587) start in plain text.
  const options = { host: config.host, port: config.port, secure: config.port === 465 };
  if (config.user || config.pass) options.auth = { user: config.user, pass: config.pass };

  const transport = createTransport(options);
  return transport.sendMail({
    from: config.from,
    to,
    subject: `Nhắc lịch chụp ${booking.code}`,
    text: [
      `Nhắc lịch chụp ảnh ${booking.code}.`,
      `Ngày: ${booking.date}`,
      `Giờ: ${booking.time}`,
      `Địa điểm: ${booking.place}`,
    ].join("\n"),
  });
}

module.exports = { sendReminderEmail };
