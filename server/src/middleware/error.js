"use strict";

const { STATUS_CODES } = require("node:http");

class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error);

  const status =
    error.status >= 400 && error.status < 500 && STATUS_CODES[error.status]
      ? Number(error.status)
      : 500;
  const reason = STATUS_CODES[status];
  const payload = {
    code: reason.toUpperCase().replace(/[^A-Z0-9]+/gu, "_"),
    message: `${reason}.`,
  };

  if (status === 500) {
    payload.message = "Internal server error.";
  } else if (error instanceof ApiError) {
    payload.message = error.message;
  } else if (error.type === "entity.parse.failed") {
    payload.message = "Invalid JSON body.";
  }

  if (status === 400) {
    payload.fields = error instanceof ApiError ? (error.fields ?? {}) : { body: payload.message };
  }

  return res.status(status).json({ error: payload });
}

module.exports = { ApiError, handleError };
