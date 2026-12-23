"use strict";

const { Router } = require("express");
const { z } = require("zod");
const { readDailySchedule } = require("../db/schedule");
const { requireAuth } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");
const { validate } = require("../middleware/validate");
const { checkClash } = require("../services/clash");

const invalidDate = "Date is required in format YYYY-MM-DD";
const querySchema = z.object({
  date: z.iso
    .date({ error: invalidDate })
    .refine((value) => !value.startsWith("0000-"), invalidDate),
});

const CLASH_CHECK_ALLOWED_FIELDS = new Set([
  "date",
  "time",
  "packageId",
  "makeupArtistId",
  "photographerId",
  "roomId",
  "ignoreBookingId",
]);

function requireAdmin(req, _res, next) {
  if (req.auth.role !== "admin") {
    return next(new ApiError(403, "Access denied. Admin role required"));
  }
  return next();
}

function createScheduleRouter() {
  const router = Router();
  router.get(
    "/",
    requireAuth,
    requireAdmin,
    validate(querySchema, "query", "Invalid schedule query"),
    async (req, res, next) => {
      try {
        return res.json(await readDailySchedule(req.query.date));
      } catch (error) {
        return next(error);
      }
    },
  );

  router.post("/clash-check", requireAuth, requireAdmin, async (req, res, next) => {
    try {
      const body = req.body;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return next(
          new ApiError(400, "Invalid clash check payload", {
            body: "Request body must be a JSON object",
          }),
        );
      }

      const unknownEntries = [];
      for (const key of Object.keys(body)) {
        if (!CLASH_CHECK_ALLOWED_FIELDS.has(key)) {
          unknownEntries.push([key, `Unknown field '${key}'`]);
        }
      }
      if (unknownEntries.length > 0) {
        return next(
          new ApiError(400, "Invalid clash check payload", Object.fromEntries(unknownEntries)),
        );
      }

      const result = await checkClash(body);
      if (result.invalid) {
        return next(new ApiError(400, "Invalid clash check payload", result.invalid));
      }
      return res.status(200).json(result);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = { createScheduleRouter };
