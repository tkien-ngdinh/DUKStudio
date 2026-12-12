'use strict';

const { ApiError } = require('./error');

// Keep the declared auth routes closed until token verification is implemented.
function requireAuth(_req, _res, next) {
  next(new ApiError(401, 'Missing or expired authentication token'));
}

function requireRole() {
  return requireAuth;
}

module.exports = { requireAuth, requireRole };
