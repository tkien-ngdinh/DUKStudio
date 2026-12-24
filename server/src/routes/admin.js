"use strict";

const { Router } = require("express");
const { z } = require("zod");
const { now } = require("../config/clock");
const {
  listAdminAccounts,
  insertAdminAccount,
  readStudioSettings,
  writeStudioSettings,
} = require("../db/admin");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");
const { validate } = require("../middleware/validate");
const { hashPassword } = require("../security/passwords");

const nameRequired = "Admin name is required";
const emailRequired = "Valid email address is required";
const passwordMinimum = "Password must be at least 6 characters";
const openingHoursRequired = "Opening hours string is required";
const reminderPositive = "Reminder hours must be a positive integer";
const hoursPattern = /^((?:[01]\d|2[0-3]):[0-5]\d)\s*-\s*((?:[01]\d|2[0-3]):[0-5]\d)$/u;

const accountSchema = z.object({
  name: z
    .string({ error: nameRequired })
    .trim()
    .min(1, nameRequired)
    .refine((value) => !value.includes("\0"), "Admin name must not contain a null character"),
  email: z
    .string({ error: emailRequired })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: emailRequired })),
  password: z.string({ error: passwordMinimum }).min(6, passwordMinimum),
});

const settingsSchema = z.object({
  openingHours: z
    .string({ error: openingHoursRequired })
    .trim()
    .min(1, openingHoursRequired)
    .transform((value, ctx) => {
      const match = hoursPattern.exec(value);
      if (!match || match[1] >= match[2]) {
        ctx.addIssue({
          code: "custom",
          message: "Opening hours must be HH:MM - HH:MM with the opening time before closing",
        });
        return z.NEVER;
      }
      const [, start, end] = match;
      return { start, end };
    }),
  reminderHoursBefore: z
    .number({ error: reminderPositive })
    .int(reminderPositive)
    .min(1, reminderPositive)
    .max(2147483647, "Reminder hours must fit in a PostgreSQL integer"),
});

function requireSuperadmin(req, _res, next) {
  if (req.auth.role !== "superadmin") {
    return next(new ApiError(403, "Access denied. Superadmin role required"));
  }
  return next();
}

function createAdminRouter() {
  const router = Router();
  router.use(requireAuth, requireSuperadmin);

  router.get("/accounts", async (_req, res, next) => {
    try {
      return res.json({ accounts: await listAdminAccounts() });
    } catch (error) {
      return next(error);
    }
  });

  router.post(
    "/accounts",
    validate(accountSchema, "body", "Invalid administrator payload"),
    async (req, res, next) => {
      const { name, email, password } = req.body;
      try {
        const passwordHash = await hashPassword(password);
        const account = await insertAdminAccount({ name, email, passwordHash, createdAt: now() });
        if (!account)
          return next(new ApiError(409, "An administrator account with this email already exists"));
        return res.status(201).json({ account });
      } catch (error) {
        return next(error);
      }
    },
  );

  router.get("/settings", async (_req, res, next) => {
    try {
      return res.json({ settings: await readStudioSettings() });
    } catch (error) {
      return next(error);
    }
  });

  router.put(
    "/settings",
    validate(settingsSchema, "body", "Invalid settings payload"),
    async (req, res, next) => {
      try {
        const settings = await writeStudioSettings(req.body);
        return res.json({ settings: { ...settings, updatedAt: now().toISOString() } });
      } catch (error) {
        return next(error);
      }
    },
  );

  return router;
}

module.exports = { createAdminRouter };
