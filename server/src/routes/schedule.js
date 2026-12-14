'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { readDailySchedule } = require('../db/schedule');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const invalidDate = 'Date is required in format YYYY-MM-DD';
const querySchema = z.object({
  date: z.iso.date({ error: invalidDate }).refine((value) => !value.startsWith('0000-'), invalidDate),
});

function createScheduleRouter() {
  const router = Router();
  router.get('/', requireAuth, requireRole('admin'), validate(querySchema, 'query', 'Invalid schedule query'),
    async (req, res, next) => {
      try {
        return res.json(await readDailySchedule(req.query.date));
      } catch (error) {
        return next(error);
      }
    });
  return router;
}

module.exports = { createScheduleRouter };
