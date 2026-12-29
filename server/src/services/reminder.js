"use strict";

const { sendReminderEmail } = require("./mail");

// Due time of the appointment reminder: reminder_hours_before ahead of the earliest
// milestone (make-up start, otherwise shoot start), in Vietnam time.
async function reminderDueAt(client, shootDate, earliestTime) {
  const { rows } = await client.query(
    "SELECT reminder_hours_before FROM studio_settings WHERE id = 1",
  );
  const appointmentMs = Date.parse(`${shootDate}T${earliestTime}:00+07:00`);
  return new Date(appointmentMs - rows[0].reminder_hours_before * 3600 * 1000);
}

// Only a booked appointment is reminded; a cancelled or finished booking never is.
// A mail sent before due_at was for an earlier appointment time (the booking was moved later),
// so the current time still needs its own reminder.
// FOR UPDATE SKIP LOCKED lets two concurrent runs each take a different reminder.
const NEXT_DUE_REMINDER = `
  SELECT r.id,
         b.code,
         u.email,
         to_char(b.shoot_date, 'DD/MM/YYYY') AS date,
         to_char(COALESCE(b.makeup_start, b.shoot_start), 'HH24:MI') AS time,
         COALESCE(rm.name, 'GradStudio') AS place
  FROM reminders r
  JOIN bookings b ON b.id = r.booking_id
  JOIN users u ON u.id = b.customer_id
  LEFT JOIN rooms rm ON rm.id = b.room_id
  WHERE (r.sent_at IS NULL OR r.sent_at < r.due_at)
    AND r.due_at <= $1
    AND b.status = 'Đã đặt lịch'
    AND r.id <> ALL($2::int[])
  ORDER BY r.due_at, r.id
  LIMIT 1
  FOR UPDATE OF r SKIP LOCKED`;

async function rollbackQuietly(client) {
  try {
    await client.query("ROLLBACK");
  } catch {
    // Keep the original failure.
  }
}

// Sends every reminder that is due at `now`. Each reminder is locked in its own transaction
// and sent_at is written only after the mail was accepted, so a failed mail is retried on the
// next run and a rerun or a concurrent run cannot send the same reminder twice.
async function dispatchDueReminders({
  pool,
  now,
  config,
  sendMail = sendReminderEmail,
  log = () => {},
}) {
  const summary = { sent: 0, failed: 0 };
  const failedIds = [];

  for (;;) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(NEXT_DUE_REMINDER, [now, failedIds]);
      if (rows.length === 0) {
        await client.query("ROLLBACK");
        return summary;
      }

      const reminder = rows[0];
      try {
        await sendMail({
          config,
          to: reminder.email,
          booking: {
            code: reminder.code,
            date: reminder.date,
            time: reminder.time,
            place: reminder.place,
          },
        });
      } catch (error) {
        await client.query("ROLLBACK");
        failedIds.push(reminder.id);
        summary.failed += 1;
        log(`Reminder for ${reminder.code} was not sent: ${error.message}`);
        continue;
      }

      await client.query("UPDATE reminders SET sent_at = $1 WHERE id = $2", [now, reminder.id]);
      await client.query("COMMIT");
      summary.sent += 1;
      log(`Reminder for ${reminder.code} sent.`);
    } catch (error) {
      await rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }
}

module.exports = { dispatchDueReminders, reminderDueAt };
