"use strict";

const express = require("express");
const { ApiError, handleError } = require("./middleware/error");
const { createAdminRouter } = require("./routes/admin");
const { createAuthRouter } = require("./routes/auth");
const { createBookingsRouter } = require("./routes/bookings");
const { createConversationsRouter } = require("./routes/conversations");
const { createCatalogRouter } = require("./routes/catalog");
const { createGalleryRouter } = require("./routes/gallery");
const { createJobsRouter } = require("./routes/jobs");
const { createPaymentsRouter } = require("./routes/payments");
const { createRemindersRouter } = require("./routes/reminders");
const { createScheduleRouter } = require("./routes/schedule");
const { createUploadsRouter } = require("./routes/uploads");

function createApp(apiRouter = express.Router()) {
  const app = express();
  app.disable("x-powered-by");

  app.use("/api", express.json());
  app.use("/api/auth", createAuthRouter());
  app.use("/api/admin", createAdminRouter());
  app.use("/api/bookings", createBookingsRouter());
  app.use("/api/conversations", createConversationsRouter());
  app.use("/api/payments", createPaymentsRouter());
  app.use("/api/catalog", createCatalogRouter());
  app.use("/api/gallery", createGalleryRouter());
  app.use("/api/reminders", createRemindersRouter());
  app.use("/api/schedule", createScheduleRouter());
  app.use("/api/staff/jobs", createJobsRouter());
  app.use("/api", createUploadsRouter());
  app.use("/api", apiRouter);
  app.use((_req, _res, next) => next(new ApiError(404, "Route not found.")));
  app.use(handleError);

  return app;
}

module.exports = { createApp };
