'use strict';

async function sendReminderEmail({ config, to, booking, createTransport = require('nodemailer').createTransport }) {
  const options = { host: config.host, port: config.port, secure: false };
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
    ].join('\n'),
  });
}

module.exports = { sendReminderEmail };
