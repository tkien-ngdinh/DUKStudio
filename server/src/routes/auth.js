'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/error');
const { validate } = require('../middleware/validate');

const emailFieldMessage = 'Email or username is required';
const passwordFieldMessage = 'Password is required';
const loginSchema = z.object({
  email: z.string({ error: emailFieldMessage }).trim().min(1, emailFieldMessage),
  password: z.string({ error: passwordFieldMessage }).min(1, passwordFieldMessage),
});

function createAuthRouter() {
  const router = Router();

  router.post('/login', validate(loginSchema, 'body', 'Invalid login payload'), (_req, _res, next) => {
    next(new ApiError(401, 'Invalid email or password'));
  });
  router.get('/me', requireAuth);
  router.post('/logout', requireAuth);

  return router;
}

module.exports = { createAuthRouter };
