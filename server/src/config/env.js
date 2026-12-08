'use strict';

const { APP_NOW, DATABASE_URL, PORT = '3001' } = process.env;

module.exports = Object.freeze({
  APP_NOW,
  DATABASE_URL,
  PORT: Number(PORT),
});
