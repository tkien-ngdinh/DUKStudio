"use strict";

const { Router } = require("express");
const { z } = require("zod");
const { readCatalog } = require("../db/catalog");
const { ApiError } = require("../middleware/error");
const { validate } = require("../middleware/validate");

const invalidFilter = "Invalid catalog filter parameter";
const invalidService = "Service must be a single non-empty string";
const querySchema = z.object({
  service: z.string({ error: invalidService }).trim().min(1, invalidService).optional(),
});

function createCatalogRouter() {
  const router = Router();
  router.get("/", validate(querySchema, "query", invalidFilter), async (req, res, next) => {
    try {
      const { service } = req.query;
      const catalog = await readCatalog(service);
      if (!catalog) {
        return next(
          new ApiError(400, invalidFilter, { service: `Service '${service}' does not exist` }),
        );
      }
      return res.json(catalog);
    } catch (error) {
      return next(error);
    }
  });
  return router;
}

module.exports = { createCatalogRouter };
