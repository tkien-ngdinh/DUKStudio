"use strict";

const { APP_NOW } = require("./env");

const appNow = APP_NOW === undefined ? undefined : parseAppNow(APP_NOW);

function parseAppNow(value) {
  const parts =
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:\d{2})?$/u.exec(value);

  if (parts) {
    const [, localTime, offset = "+07:00"] = parts;
    const timestamp = Date.parse(`${localTime}${offset}`);
    const calendarTime = new Date(`${localTime}Z`);

    if (
      Number.isFinite(timestamp) &&
      calendarTime.toISOString().slice(0, 16) === localTime.slice(0, 16)
    ) {
      return timestamp;
    }
  }

  throw new Error("APP_NOW must be a valid ISO 8601 date and time.");
}

function now() {
  return appNow === undefined ? new Date() : new Date(appNow);
}

module.exports = { now };
