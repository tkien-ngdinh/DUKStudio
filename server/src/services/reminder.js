'use strict';

// Due time of the appointment reminder: reminder_hours_before ahead of the earliest
// milestone (make-up start, otherwise shoot start), in Vietnam time.
async function reminderDueAt(client, shootDate, earliestTime) {
  const { rows } = await client.query(
    'SELECT reminder_hours_before FROM studio_settings WHERE id = 1',
  );
  const appointmentMs = Date.parse(`${shootDate}T${earliestTime}:00+07:00`);
  return new Date(appointmentMs - rows[0].reminder_hours_before * 3600 * 1000);
}

module.exports = { reminderDueAt };
