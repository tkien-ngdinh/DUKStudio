'use strict';

const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Router } = require('express');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { JWT_SECRET } = require('../config/env');
const { findUserForSignIn, findUserProfile } = require('../db/users');
const { authenticationRequired, requireAuth } = require('../middleware/auth');
const { ApiError } = require('../middleware/error');
const { validate } = require('../middleware/validate');
const { comparePassword } = require('../security/passwords');

// Compare a bcrypt hash even when the login identifier has no matching account.
const unknownUserHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 10);
const emailFieldMessage = 'Email or username is required';
const passwordFieldMessage = 'Password is required';
const loginSchema = z.object({
  email: z.string({ error: emailFieldMessage }).trim().min(1, emailFieldMessage),
  password: z.string({ error: passwordFieldMessage }).min(1, passwordFieldMessage),
});

async function signIn(req, res, next) {
  try {
    const account = await findUserForSignIn(req.body.email);
    const { password_hash: passwordHash, ...user } = account ?? {};
    const matches = await comparePassword(req.body.password, passwordHash ?? unknownUserHash);
    if (!account || !matches) return next(new ApiError(401, 'Invalid email or password'));

    const token = jwt.sign({ role: user.role }, JWT_SECRET, {
      algorithm: 'HS256',
      subject: user.id,
      expiresIn: '8h',
    });
    return res.json({ token, user });
  } catch (error) {
    return next(error);
  }
}

async function getProfile(req, res, next) {
  try {
    const user = await findUserProfile(req.auth.userId);
    if (!user) return next(authenticationRequired());

    return res.json({ user: { ...user, role: req.auth.role } });
  } catch (error) {
    return next(error);
  }
}

function createAuthRouter() {
  const router = Router();

  router.post('/login', validate(loginSchema, 'body', 'Invalid login payload'), signIn);
  router.get('/me', requireAuth, getProfile);
  router.post('/logout', requireAuth, (_req, res) => {
    res.json({ success: true, message: 'Logged out successfully' });
  });

  return router;
}

module.exports = { createAuthRouter };
