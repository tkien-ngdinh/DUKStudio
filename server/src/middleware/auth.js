"use strict";

const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config/env");
const { ApiError } = require("./error");

const roles = new Set(["customer", "admin", "staff", "superadmin"]);

function authenticationRequired() {
  return new ApiError(401, "Missing or expired authentication token");
}

function requireAuth(req, _res, next) {
  const bearer = /^Bearer[ \t]+(\S+)$/iu.exec(req.get("Authorization") ?? "");
  if (!bearer) return next(authenticationRequired());

  let claims;
  try {
    claims = jwt.verify(bearer[1], JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    return next(authenticationRequired());
  }

  if (
    typeof claims?.sub !== "string" ||
    !claims.sub ||
    !roles.has(claims.role) ||
    !Number.isFinite(claims.exp)
  ) {
    return next(authenticationRequired());
  }

  req.auth = { userId: claims.sub, role: claims.role };
  return next();
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) return next(authenticationRequired());
    if (!allowedRoles.includes(req.auth.role)) return next(new ApiError(403, "Access denied."));
    return next();
  };
}

module.exports = { authenticationRequired, requireAuth, requireRole };
