'use strict';

const express = require('express');
const { ApiError, handleError } = require('./middleware/error');

function createApp(apiRouter = express.Router()) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', express.json(), apiRouter);
  app.use((_req, _res, next) => next(new ApiError(404, 'Route not found.')));
  app.use(handleError);

  return app;
}

module.exports = { createApp };
