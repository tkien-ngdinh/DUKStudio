'use strict';

const { ApiError } = require('./error');

function validate(schema, source = 'body', message = 'Invalid request payload.') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (result.success) {
      req[source] = result.data;
      return next();
    }

    const fields = Object.fromEntries(result.error.issues.map(({ path, message }) => [
      path.join('.') || source,
      message,
    ]));
    return next(new ApiError(400, message, fields));
  };
}

module.exports = { validate };
