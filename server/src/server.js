'use strict';

const { PORT } = require('./config/env');
const { createApp } = require('./app');

const server = createApp().listen(PORT, '127.0.0.1', () => {
  console.log(`GradStudio API listening on port ${server.address().port}.`);
});
