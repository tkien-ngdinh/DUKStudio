"use strict";

const { randomUUID } = require("node:crypto");
const { Router } = require("express");
const { z } = require("zod");
const clock = require("../config/clock");
const pool = require("../db/pool");
const { requireAuth, requireRole } = require("../middleware/auth");
const { ApiError } = require("../middleware/error");
const { validate } = require("../middleware/validate");

const ALLOWED_STATUSES = new Set(["Chưa trả lời", "Đang tư vấn", "Đã chốt lịch", "Hoàn thành"]);

const PG_INT4_MAX = 2147483647;

function isValidCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function formatDateVn(ymd) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(String(ymd));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(ymd);
}

function parseTimeRange(value) {
  const match = /^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/u.exec(value.trim());
  if (!match) return null;
  const [, start, end] = match;
  const isValidClock = (t) => {
    const [hh, mm] = t.split(":").map(Number);
    return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
  };
  if (!isValidClock(start) || !isValidClock(end) || start >= end) return null;
  return { start, end };
}

function isValidTime(value) {
  const match = /^(\d{2}):(\d{2})$/u.exec(value);
  if (!match) return false;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

const createConversationSchema = z.object({
  packageId: z.string({ error: "Package ID is required" }).trim().min(1, "Package ID is required"),
  preferredDate: z
    .string({ error: "Preferred shoot date is required" })
    .trim()
    .min(1, "Preferred shoot date is required")
    .refine(isValidCalendarDate, "Preferred shoot date must be YYYY-MM-DD"),
  message: z
    .string({ error: "Inquiry message is required" })
    .trim()
    .min(1, "Inquiry message is required"),
  preferredTime: z
    .string()
    .trim()
    .refine((val) => val === "" || isValidTime(val), "Preferred time must be HH:MM")
    .optional(),
  extras: z.array(z.string().trim().min(1)).optional().default([]),
  participantCount: z
    .number()
    .int("Participant count must be an integer")
    .positive("Participant count must be a positive integer")
    .max(PG_INT4_MAX, "Participant count is out of range")
    .nullable()
    .optional(),
  notes: z.string().trim().nullable().optional(),
});

const sendMessageSchema = z.object({
  text: z.string({ error: "Message text is required" }).trim().min(1, "Message text is required"),
});

const proposeTimeSchema = z.object({
  date: z
    .string({ error: "Shoot date is required" })
    .trim()
    .min(1, "Shoot date is required")
    .refine(isValidCalendarDate, "Shoot date must be YYYY-MM-DD"),
  makeup: z
    .union([z.string(), z.null()])
    .optional()
    .transform(normalizeOptionalString)
    .refine(
      (val) => val === null || parseTimeRange(val) !== null,
      "Makeup timeslot must be HH:MM - HH:MM",
    ),
  shoot: z
    .string({ error: "Shoot timeslot is required" })
    .trim()
    .min(1, "Shoot timeslot is required")
    .refine((val) => parseTimeRange(val) !== null, "Shoot timeslot must be HH:MM - HH:MM"),
  room: z.union([z.string(), z.null()]).optional().transform(normalizeOptionalString),
  photographerId: z.union([z.string(), z.null()]).optional().transform(normalizeOptionalString),
  makeupStaffId: z.union([z.string(), z.null()]).optional().transform(normalizeOptionalString),
  text: z.string().trim().optional(),
});

const respondProposalSchema = z.object({
  proposalId: z
    .string({ error: "Proposal ID is required" })
    .trim()
    .min(1, "Proposal ID is required"),
  decision: z.enum(["accept", "decline"], {
    error: "Decision must be either 'accept' or 'decline'",
  }),
});

async function safeRollback(client) {
  if (!client) return;
  try {
    await client.query("ROLLBACK");
  } catch {
    // Preserve the original failure for the shared error handler.
  }
}

async function nextMessageId(client, conversationId) {
  const { rows } = await client.query(
    "SELECT count(*)::int AS count FROM messages WHERE conversation_id = $1",
    [conversationId],
  );
  const seq = String(rows[0].count + 1).padStart(6, "0");
  return `m-z-${seq}-${randomUUID().slice(0, 8)}`;
}

async function nextProposalId(client) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('gradstudio.proposals.id'))");
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(substring(id FROM '^prop-([0-9]+)$')::int), 0) AS max_seq
     FROM proposals`,
  );
  const seq = rows[0].max_seq + 1;
  return `prop-${String(seq).padStart(2, "0")}`;
}

function formatProposal(row) {
  const formatted = {
    id: row.id,
    date: row.shoot_date,
    makeup: row.makeup_start && row.makeup_end ? `${row.makeup_start} - ${row.makeup_end}` : null,
    shoot: `${row.shoot_start} - ${row.shoot_end}`,
    room: row.room_name ?? null,
    status: row.status,
  };
  if (row.photographer_id) formatted.photographerId = row.photographer_id;
  if (row.makeup_staff_id) formatted.makeupStaffId = row.makeup_staff_id;
  return formatted;
}

function formatMessage(row, proposalMap) {
  const isAdmin = row.sender_role === "admin" || row.sender_id === null;
  const formatted = {
    id: row.id,
    sender: isAdmin ? "admin" : "customer",
    senderName: isAdmin ? "DUKStudio" : row.sender_name,
    text: row.body,
    timestamp: row.created_at.toISOString(),
  };
  if (row.proposal_id && proposalMap.has(row.proposal_id)) {
    formatted.proposal = proposalMap.get(row.proposal_id);
  }
  return formatted;
}

async function fetchConversationDetail(client, conversationId) {
  const convResult = await client.query(
    `SELECT c.id,
            c.customer_id,
            u.name AS customer_name,
            c.package_id,
            to_char(c.preferred_date, 'YYYY-MM-DD') AS preferred_date,
            to_char(c.preferred_time, 'HH24:MI') AS preferred_time,
            c.participant_count,
            c.notes,
            c.status,
            c.created_at,
            b.code AS booking_code
     FROM conversations c
     JOIN users u ON u.id = c.customer_id
     LEFT JOIN bookings b ON b.conversation_id = c.id
     WHERE c.id = $1`,
    [conversationId],
  );
  if (convResult.rowCount === 0) return null;
  const conv = convResult.rows[0];

  const extrasResult = await client.query(
    "SELECT extra_id FROM conversation_extras WHERE conversation_id = $1 ORDER BY extra_id ASC",
    [conversationId],
  );
  const proposalsResult = await client.query(
    `SELECT p.id,
            to_char(p.shoot_date, 'YYYY-MM-DD') AS shoot_date,
            to_char(p.shoot_start, 'HH24:MI') AS shoot_start,
            to_char(p.shoot_end, 'HH24:MI') AS shoot_end,
            to_char(p.makeup_start, 'HH24:MI') AS makeup_start,
            to_char(p.makeup_end, 'HH24:MI') AS makeup_end,
            p.photographer_id,
            p.makeup_staff_id,
            r.name AS room_name,
            p.status
     FROM proposals p
     LEFT JOIN rooms r ON r.id = p.room_id
     WHERE p.conversation_id = $1
     ORDER BY p.created_at ASC, p.id ASC`,
    [conversationId],
  );
  const messagesResult = await client.query(
    `SELECT m.id,
            m.sender_id,
            u.role AS sender_role,
            u.name AS sender_name,
            m.proposal_id,
            m.body,
            m.created_at
     FROM messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = $1
     ORDER BY m.created_at ASC, m.id ASC`,
    [conversationId],
  );

  const proposals = proposalsResult.rows.map(formatProposal);
  const proposalMap = new Map(proposals.map((p) => [p.id, p]));
  const messages = messagesResult.rows.map((m) => formatMessage(m, proposalMap));
  const lastMessageAt =
    messages.length > 0 ? messages[messages.length - 1].timestamp : conv.created_at.toISOString();

  const request =
    conv.package_id === null
      ? null
      : {
          packageId: conv.package_id,
          preferredDate: conv.preferred_date,
          preferredTime: conv.preferred_time ?? null,
          extras: extrasResult.rows.map((r) => r.extra_id),
          notes: conv.notes ?? null,
          participantCount: conv.participant_count ?? null,
        };

  return {
    id: conv.id,
    customerId: conv.customer_id,
    customerName: conv.customer_name,
    status: conv.status,
    lastMessageAt,
    bookingId: conv.booking_code ?? null,
    request,
    proposals,
    messages,
  };
}

async function listConversations(req, res, next) {
  try {
    let statusFilter = null;
    if (req.query.status !== undefined) {
      if (typeof req.query.status !== "string" || !ALLOWED_STATUSES.has(req.query.status.trim())) {
        return next(
          new ApiError(400, "Invalid status filter", { status: "Invalid conversation status" }),
        );
      }
      statusFilter = req.query.status.trim();
    }

    const conditions = [];
    const params = [];

    if (req.auth.role === "customer") {
      params.push(req.auth.userId);
      conditions.push(`c.customer_id = $${params.length}`);
    }
    if (statusFilter !== null) {
      params.push(statusFilter);
      conditions.push(`c.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await pool.query(
      `SELECT c.id,
              c.customer_id,
              u.name AS customer_name,
              c.package_id,
              to_char(c.preferred_date, 'YYYY-MM-DD') AS preferred_date,
              to_char(c.preferred_time, 'HH24:MI') AS preferred_time,
              c.participant_count,
              c.notes,
              c.status,
              c.created_at,
              b.code AS booking_code,
              COALESCE(MAX(m.created_at), c.created_at) AS last_message_at
       FROM conversations c
       JOIN users u ON u.id = c.customer_id
       LEFT JOIN bookings b ON b.conversation_id = c.id
       LEFT JOIN messages m ON m.conversation_id = c.id
       ${whereClause}
       GROUP BY c.id, u.name, b.code
       ORDER BY last_message_at DESC, c.created_at DESC, c.id DESC`,
      params,
    );

    const conversations = result.rows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      status: row.status,
      lastMessageAt: row.last_message_at.toISOString(),
      bookingId: row.booking_code ?? null,
      request:
        row.package_id === null
          ? null
          : {
              packageId: row.package_id,
              preferredDate: row.preferred_date,
              preferredTime: row.preferred_time ?? null,
              notes: row.notes ?? null,
              participantCount: row.participant_count ?? null,
            },
    }));

    return res.json({ conversations });
  } catch (error) {
    return next(error);
  }
}

async function getConversation(req, res, next) {
  try {
    if (req.params.id.includes("\0")) {
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }
    // Check conversation ownership before fetching messages and proposals.
    const accessRes = await pool.query("SELECT id, customer_id FROM conversations WHERE id = $1", [
      req.params.id,
    ]);
    if (accessRes.rowCount === 0) {
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }
    if (req.auth.role === "customer" && accessRes.rows[0].customer_id !== req.auth.userId) {
      return next(
        new ApiError(403, "Access denied. You are not authorized to view this conversation"),
      );
    }

    const conversation = await fetchConversationDetail(pool, req.params.id);
    if (!conversation) {
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }

    return res.json({ conversation });
  } catch (error) {
    return next(error);
  }
}

async function createConversation(req, res, next) {
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const { packageId, preferredDate, message, preferredTime, extras, participantCount, notes } =
      req.body;
    const pkgResult = await client.query(
      "SELECT id, price_vnd, price_unit FROM packages WHERE id = $1",
      [packageId],
    );
    if (pkgResult.rowCount === 0) {
      await safeRollback(client);
      return next(
        new ApiError(400, "Invalid conversation payload", { packageId: "Unknown package ID" }),
      );
    }
    const pkg = pkgResult.rows[0];
    if (pkg.price_unit === "người") {
      if (participantCount === undefined || participantCount === null) {
        await safeRollback(client);
        return next(
          new ApiError(400, "Invalid conversation payload", {
            participantCount: "Participant count is required for per-person packages",
          }),
        );
      }
      if (pkg.price_vnd * participantCount > PG_INT4_MAX) {
        await safeRollback(client);
        return next(
          new ApiError(400, "Invalid conversation payload", {
            participantCount: "Participant count exceeds maximum supported booking total",
          }),
        );
      }
    }

    if (extras.length > 0) {
      const extrasResult = await client.query("SELECT id FROM extras WHERE id = ANY($1::text[])", [
        extras,
      ]);
      if (extrasResult.rowCount !== new Set(extras).size) {
        await safeRollback(client);
        return next(
          new ApiError(400, "Invalid conversation payload", { extras: "Unknown extra ID" }),
        );
      }
    }

    const latestResult = await client.query(
      `SELECT id, status
       FROM conversations
       WHERE customer_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 1
       FOR UPDATE`,
      [req.auth.userId],
    );

    const now = clock.now();
    const latest = latestResult.rows[0];
    let latestHasBooking = false;
    if (latest) {
      const bookingCheck = await client.query(
        "SELECT id FROM bookings WHERE conversation_id = $1",
        [latest.id],
      );
      latestHasBooking = bookingCheck.rowCount > 0;
    }
    let conversationId;

    if (latest && latest.status !== "Hoàn thành" && !latestHasBooking) {
      conversationId = latest.id;
      await client.query(
        `UPDATE conversations
         SET package_id = $1,
             preferred_date = $2,
             preferred_time = $3,
             participant_count = $4,
             notes = $5,
             status = 'Chưa trả lời'
         WHERE id = $6`,
        [
          packageId,
          preferredDate,
          preferredTime || null,
          participantCount ?? null,
          notes ?? null,
          conversationId,
        ],
      );
      await client.query("DELETE FROM conversation_extras WHERE conversation_id = $1", [
        conversationId,
      ]);
      await client.query(
        "UPDATE proposals SET status = 'replaced' WHERE conversation_id = $1 AND status IN ('pending', 'agreed', 'declined')",
        [conversationId],
      );
    } else {
      conversationId = `c-${randomUUID()}`;
      await client.query(
        `INSERT INTO conversations (
           id, customer_id, package_id, preferred_date, preferred_time,
           participant_count, notes, status, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'Chưa trả lời', $8)`,
        [
          conversationId,
          req.auth.userId,
          packageId,
          preferredDate,
          preferredTime || null,
          participantCount ?? null,
          notes ?? null,
          now,
        ],
      );
    }

    for (const extraId of new Set(extras)) {
      await client.query(
        "INSERT INTO conversation_extras (conversation_id, extra_id) VALUES ($1, $2)",
        [conversationId, extraId],
      );
    }

    const messageId = await nextMessageId(client, conversationId);
    await client.query(
      `INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [messageId, conversationId, req.auth.userId, message, now],
    );

    const conversation = await fetchConversationDetail(client, conversationId);
    const conversationWithoutProposals = { ...conversation };
    delete conversationWithoutProposals.proposals;
    await client.query("COMMIT");
    return res.status(201).json({ conversation: conversationWithoutProposals });
  } catch (error) {
    await safeRollback(client);
    return next(error);
  } finally {
    if (client) client.release();
  }
}

async function sendMessage(req, res, next) {
  if (req.params.id.includes("\0")) {
    return next(new ApiError(404, `Conversation ${req.params.id} not found`));
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const convResult = await client.query(
      `SELECT id, customer_id, status
       FROM conversations
       WHERE id = $1
       FOR UPDATE`,
      [req.params.id],
    );
    if (convResult.rowCount === 0) {
      await safeRollback(client);
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }

    const conv = convResult.rows[0];
    if (req.auth.role === "customer" && conv.customer_id !== req.auth.userId) {
      await safeRollback(client);
      return next(
        new ApiError(403, "Access denied. You are not authorized to message this conversation"),
      );
    }

    const now = clock.now();

    if (req.auth.role === "customer" && conv.status === "Hoàn thành") {
      const newConversationId = `c-${randomUUID()}`;
      await client.query(
        `INSERT INTO conversations (id, customer_id, status, created_at)
         VALUES ($1, $2, 'Chưa trả lời', $3)`,
        [newConversationId, conv.customer_id, now],
      );

      const messageId = await nextMessageId(client, newConversationId);
      await client.query(
        `INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [messageId, newConversationId, req.auth.userId, req.body.text, now],
      );

      const conversation = await fetchConversationDetail(client, newConversationId);
      await client.query("COMMIT");
      return res.status(201).json({ conversation });
    }

    if (req.auth.role === "admin" && conv.status === "Chưa trả lời") {
      await client.query("UPDATE conversations SET status = 'Đang tư vấn' WHERE id = $1", [
        conv.id,
      ]);
    }

    const messageId = await nextMessageId(client, conv.id);
    await client.query(
      `INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [messageId, conv.id, req.auth.userId, req.body.text, now],
    );

    const userResult = await client.query("SELECT name, role FROM users WHERE id = $1", [
      req.auth.userId,
    ]);
    const sender = userResult.rows[0];
    await client.query("COMMIT");

    const isAdmin = sender.role === "admin";
    return res.status(201).json({
      message: {
        id: messageId,
        sender: isAdmin ? "admin" : "customer",
        senderName: isAdmin ? "DUKStudio" : sender.name,
        text: req.body.text,
        timestamp: now.toISOString(),
      },
    });
  } catch (error) {
    await safeRollback(client);
    return next(error);
  } finally {
    if (client) client.release();
  }
}

async function proposeTime(req, res, next) {
  if (req.params.id.includes("\0")) {
    return next(new ApiError(404, `Conversation ${req.params.id} not found`));
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const convResult = await client.query(
      `SELECT c.id,
              c.status,
              c.package_id,
              p.makeup_minutes,
              p.default_room_id
       FROM conversations c
       LEFT JOIN packages p ON p.id = c.package_id
       WHERE c.id = $1
       FOR UPDATE OF c`,
      [req.params.id],
    );
    if (convResult.rowCount === 0) {
      await safeRollback(client);
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }

    const conv = convResult.rows[0];
    const bookingCheck = await client.query(
      "SELECT code FROM bookings WHERE conversation_id = $1",
      [conv.id],
    );
    if (conv.status === "Hoàn thành" || bookingCheck.rowCount > 0) {
      await safeRollback(client);
      return next(
        new ApiError(409, "Cannot propose a new time for a booked or completed conversation"),
      );
    }
    if (conv.package_id === null) {
      await safeRollback(client);
      return next(
        new ApiError(
          409,
          "Cannot propose a shoot time for a conversation without a booking request",
        ),
      );
    }

    const parsed = proposeTimeSchema.safeParse(req.body);
    const fieldErrors = {};
    if (!parsed.success) {
      for (const { path, message } of parsed.error.issues) {
        const key = path.join(".") || "body";
        if (!fieldErrors[key]) fieldErrors[key] = message;
      }
    }

    const requiresMakeup = conv.package_id !== null && Number(conv.makeup_minutes) > 0;
    const requiresRoom = conv.package_id !== null && conv.default_room_id !== null;
    const rawMakeup = normalizeOptionalString(req.body?.makeup);
    const rawRoom = normalizeOptionalString(req.body?.room);

    if (requiresMakeup && !fieldErrors.makeup && !rawMakeup) {
      fieldErrors.makeup = "Makeup timeslot is required";
    }
    if (requiresRoom && !fieldErrors.room && !rawRoom) {
      fieldErrors.room = "Studio room is required";
    }

    if (Object.keys(fieldErrors).length > 0) {
      await safeRollback(client);
      return next(new ApiError(400, "Invalid proposal payload", fieldErrors));
    }

    const data = parsed.data;

    let room = null;
    if (data.room) {
      const roomResult = await client.query(
        "SELECT id, name FROM rooms WHERE id = $1 OR name = $1 LIMIT 1",
        [data.room],
      );
      if (roomResult.rowCount === 0) {
        await safeRollback(client);
        return next(new ApiError(400, "Invalid proposal payload", { room: "Unknown studio room" }));
      }
      room = roomResult.rows[0];
    }

    const staffErrors = {};
    if (data.photographerId) {
      const photoRes = await client.query(
        "SELECT user_id FROM staff WHERE user_id = $1 AND specialty = 'photographer'",
        [data.photographerId],
      );
      if (photoRes.rowCount === 0) {
        staffErrors.photographerId = `Staff ${data.photographerId} is not a photographer`;
      }
    }
    if (data.makeupStaffId) {
      const makeupStaffRes = await client.query(
        "SELECT user_id FROM staff WHERE user_id = $1 AND specialty = 'makeup'",
        [data.makeupStaffId],
      );
      if (makeupStaffRes.rowCount === 0) {
        staffErrors.makeupStaffId = `Staff ${data.makeupStaffId} is not a make-up artist`;
      }
    }
    if (Object.keys(staffErrors).length > 0) {
      await safeRollback(client);
      return next(new ApiError(400, "Invalid proposal payload", staffErrors));
    }

    const makeupRange = data.makeup ? parseTimeRange(data.makeup) : null;
    const shootRange = parseTimeRange(data.shoot);
    const now = clock.now();

    await client.query(
      "UPDATE proposals SET status = 'replaced' WHERE conversation_id = $1 AND status IN ('pending', 'agreed', 'declined')",
      [req.params.id],
    );

    const proposalId = await nextProposalId(client);
    await client.query(
      `INSERT INTO proposals (
         id, conversation_id, shoot_date, shoot_start, shoot_end,
         photographer_id, makeup_start, makeup_end, makeup_staff_id,
         room_id, status, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', $11)`,
      [
        proposalId,
        req.params.id,
        data.date,
        shootRange.start,
        shootRange.end,
        data.photographerId ?? null,
        makeupRange ? makeupRange.start : null,
        makeupRange ? makeupRange.end : null,
        data.makeupStaffId ?? null,
        room ? room.id : null,
        now,
      ],
    );

    await client.query("UPDATE conversations SET status = 'Đang tư vấn' WHERE id = $1", [
      req.params.id,
    ]);

    const summaryParts = [];
    if (makeupRange) summaryParts.push(`makeup ${makeupRange.start} - ${makeupRange.end}`);
    summaryParts.push(
      `chụp ${shootRange.start} - ${shootRange.end}${room ? ` (${room.name})` : ""}`,
    );
    const messageText =
      data.text && data.text.length > 0
        ? data.text
        : `Studio đề xuất lịch chụp: ${summaryParts.join(" và ")} ngày ${formatDateVn(data.date)}.`;
    const messageId = await nextMessageId(client, req.params.id);

    await client.query(
      `INSERT INTO messages (id, conversation_id, sender_id, proposal_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [messageId, req.params.id, req.auth.userId, proposalId, messageText, now],
    );

    await client.query("COMMIT");

    const proposal = formatProposal({
      id: proposalId,
      shoot_date: data.date,
      makeup_start: makeupRange ? makeupRange.start : null,
      makeup_end: makeupRange ? makeupRange.end : null,
      shoot_start: shootRange.start,
      shoot_end: shootRange.end,
      room_name: room ? room.name : null,
      photographer_id: data.photographerId ?? null,
      makeup_staff_id: data.makeupStaffId ?? null,
      status: "pending",
    });

    return res.status(200).json({
      proposal,
      message: {
        id: messageId,
        sender: "admin",
        senderName: "DUKStudio",
        text: messageText,
        timestamp: now.toISOString(),
        proposal,
      },
    });
  } catch (error) {
    await safeRollback(client);
    return next(error);
  } finally {
    if (client) client.release();
  }
}

async function respondProposal(req, res, next) {
  if (req.params.id.includes("\0")) {
    return next(new ApiError(404, `Conversation ${req.params.id} not found`));
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const convResult = await client.query(
      "SELECT id, customer_id FROM conversations WHERE id = $1 FOR UPDATE",
      [req.params.id],
    );
    if (convResult.rowCount === 0) {
      await safeRollback(client);
      return next(new ApiError(404, `Conversation ${req.params.id} not found`));
    }

    const conv = convResult.rows[0];
    if (conv.customer_id !== req.auth.userId) {
      await safeRollback(client);
      return next(
        new ApiError(
          403,
          "Access denied. Only the customer who owns this conversation can respond to the proposal",
        ),
      );
    }

    const parsed = respondProposalSchema.safeParse(req.body);
    if (!parsed.success) {
      await safeRollback(client);
      const fields = Object.fromEntries(
        parsed.error.issues.map(({ path, message }) => [path.join(".") || "body", message]),
      );
      return next(new ApiError(400, "Invalid proposal response", fields));
    }
    const { proposalId, decision } = parsed.data;

    const propResult = await client.query(
      `SELECT p.id,
              to_char(p.shoot_date, 'YYYY-MM-DD') AS shoot_date,
              to_char(p.shoot_start, 'HH24:MI') AS shoot_start,
              to_char(p.shoot_end, 'HH24:MI') AS shoot_end,
              to_char(p.makeup_start, 'HH24:MI') AS makeup_start,
              to_char(p.makeup_end, 'HH24:MI') AS makeup_end,
              p.photographer_id,
              p.makeup_staff_id,
              r.name AS room_name,
              p.status
       FROM proposals p
       LEFT JOIN rooms r ON r.id = p.room_id
       WHERE p.id = $1 AND p.conversation_id = $2
       FOR UPDATE OF p`,
      [proposalId, req.params.id],
    );

    if (propResult.rowCount === 0 || propResult.rows[0].status !== "pending") {
      await safeRollback(client);
      return next(new ApiError(409, "This proposal is no longer the latest pending proposal"));
    }

    const accepted = decision === "accept";
    const nextProposalStatus = accepted ? "agreed" : "declined";
    const nextConversationStatus = accepted ? "Đã chốt lịch" : "Đang tư vấn";
    const replyText = accepted
      ? "Dạ em đồng ý lịch này ạ!"
      : "Khung giờ này em bận mất rồi, studio còn giờ nào khác không ạ?";
    const now = clock.now();
    const messageId = await nextMessageId(client, req.params.id);

    await client.query("UPDATE proposals SET status = $1 WHERE id = $2", [
      nextProposalStatus,
      proposalId,
    ]);
    await client.query("UPDATE conversations SET status = $1 WHERE id = $2", [
      nextConversationStatus,
      req.params.id,
    ]);
    await client.query(
      `INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [messageId, req.params.id, req.auth.userId, replyText, now],
    );

    const userResult = await client.query("SELECT name FROM users WHERE id = $1", [
      req.auth.userId,
    ]);
    const customerName = userResult.rows[0].name;
    await client.query("COMMIT");

    const proposalRow = { ...propResult.rows[0], status: nextProposalStatus };
    return res.status(200).json({
      status: nextConversationStatus,
      proposal: formatProposal(proposalRow),
      message: {
        id: messageId,
        sender: "customer",
        senderName: customerName,
        text: replyText,
        timestamp: now.toISOString(),
      },
    });
  } catch (error) {
    await safeRollback(client);
    return next(error);
  } finally {
    if (client) client.release();
  }
}

function createConversationsRouter() {
  const router = Router();

  router.get("/", requireAuth, requireRole("customer", "admin"), listConversations);
  router.post(
    "/",
    requireAuth,
    requireRole("customer"),
    validate(createConversationSchema, "body", "Invalid conversation payload"),
    createConversation,
  );
  router.get("/:id", requireAuth, requireRole("customer", "admin"), getConversation);
  router.post(
    "/:id/messages",
    requireAuth,
    requireRole("customer", "admin"),
    validate(sendMessageSchema, "body", "Invalid message payload"),
    sendMessage,
  );
  router.post("/:id/propose-time", requireAuth, requireRole("admin"), proposeTime);
  router.post("/:id/respond-proposal", requireAuth, requireRole("customer"), respondProposal);

  return router;
}

module.exports = { createConversationsRouter };
