'use strict';

const pool = require('../db/pool');

function isValidDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function parseTimeMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/u.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function dbTimeToMinutes(value) {
  const hhmm = String(value).slice(0, 5);
  return parseTimeMinutes(hhmm);
}

function formatMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function shortPackageName(name) {
  return String(name)
    .replace(/^Gói(?:\s+Tốt\s+nghiệp)?\s+/iu, '')
    .replace(/\s*\([^)]*\)/gu, '')
    .trim();
}

async function validateAndLoadContext(input, db = pool) {
  const fields = {};
  const {
    date,
    time,
    packageId,
    makeupArtistId,
    photographerId,
    roomId,
    ignoreBookingId,
  } = input || {};

  if (!isValidDate(date)) {
    fields.date = 'Date is required in format YYYY-MM-DD';
  }

  const shootStartMin = parseTimeMinutes(time);
  if (shootStartMin === null) {
    fields.time = 'Time is required in format HH:MM';
  }

  let pkg = null;
  if (typeof packageId !== 'string' || !packageId.trim()) {
    fields.packageId = 'packageId is required';
  } else if (packageId.includes('\0')) {
    fields.packageId = 'Unknown package';
  } else {
    const pkgResult = await db.query(
      `SELECT p.id, p.name, p.default_room_id, p.makeup_minutes, p.shoot_minutes,
              r.name AS default_room_name
       FROM packages p
       LEFT JOIN rooms r ON r.id = p.default_room_id
       WHERE p.id = $1`,
      [packageId],
    );
    if (pkgResult.rows.length === 0) {
      fields.packageId = 'Unknown package';
    } else {
      pkg = pkgResult.rows[0];
    }
  }

  let photographer = null;
  if (typeof photographerId !== 'string' || !photographerId.trim()) {
    fields.photographerId = 'photographerId is required';
  } else if (photographerId.includes('\0')) {
    fields.photographerId = 'Unknown photographer';
  } else {
    const photoResult = await db.query(
      `SELECT u.id, u.name, s.specialty
       FROM users u
       LEFT JOIN staff s ON s.user_id = u.id
       WHERE u.id = $1`,
      [photographerId],
    );
    if (photoResult.rows.length === 0 || !photoResult.rows[0].specialty) {
      fields.photographerId = 'Unknown photographer';
    } else if (photoResult.rows[0].specialty !== 'photographer') {
      fields.photographerId = `Staff ${photographerId} is not a photographer`;
    } else {
      photographer = photoResult.rows[0];
    }
  }

  let makeupArtist = null;
  const needsMakeup = pkg ? pkg.makeup_minutes > 0 : Boolean(makeupArtistId);
  if (pkg && pkg.makeup_minutes === 0) {
    if (
      makeupArtistId !== undefined
      && makeupArtistId !== null
      && (typeof makeupArtistId !== 'string' || makeupArtistId.trim().length > 0)
    ) {
      fields.makeupArtistId = 'This package does not include make-up';
    }
  } else if (pkg && pkg.makeup_minutes > 0) {
    if (typeof makeupArtistId !== 'string' || !makeupArtistId.trim()) {
      fields.makeupArtistId = 'makeupArtistId is required';
    }
  }
  if (needsMakeup && typeof makeupArtistId === 'string' && makeupArtistId.trim()) {
    if (makeupArtistId.includes('\0')) {
      fields.makeupArtistId = 'Unknown make-up artist';
    } else {
      const makeupResult = await db.query(
        `SELECT u.id, u.name, s.specialty
         FROM users u
         LEFT JOIN staff s ON s.user_id = u.id
         WHERE u.id = $1`,
        [makeupArtistId],
      );
      if (makeupResult.rows.length === 0 || !makeupResult.rows[0].specialty) {
        fields.makeupArtistId = 'Unknown make-up artist';
      } else if (makeupResult.rows[0].specialty !== 'makeup') {
        fields.makeupArtistId = `Staff ${makeupArtistId} is not a make-up artist`;
      } else {
        makeupArtist = makeupResult.rows[0];
      }
    }
  }

  let room = null;
  if (pkg && !pkg.default_room_id) {
    if (
      roomId !== undefined
      && roomId !== null
      && (typeof roomId !== 'string' || roomId.trim().length > 0)
    ) {
      fields.roomId = 'This package does not use a studio room';
    }
  } else if (pkg && pkg.default_room_id) {
    if (typeof roomId !== 'string' || !roomId.trim()) {
      fields.roomId = 'roomId is required';
    } else if (roomId.includes('\0')) {
      fields.roomId = 'Unknown room';
    } else {
      const roomResult = await db.query(
        'SELECT id, name FROM rooms WHERE id = $1',
        [roomId],
      );
      if (roomResult.rows.length === 0) {
        fields.roomId = 'Unknown room';
      } else if (roomId !== pkg.default_room_id) {
        fields.roomId = `This package requires ${pkg.default_room_name} (${pkg.default_room_id})`;
      } else {
        room = roomResult.rows[0];
      }
    }
  }

  let normalizedIgnoreCode = null;
  if (ignoreBookingId !== undefined) {
    if (typeof ignoreBookingId !== 'string' || !ignoreBookingId.trim() || ignoreBookingId.includes('\0')) {
      fields.ignoreBookingId = 'Unknown booking';
    } else {
      const bookingResult = await db.query(
        'SELECT code FROM bookings WHERE code = $1',
        [ignoreBookingId],
      );
      if (bookingResult.rows.length === 0) {
        fields.ignoreBookingId = 'Unknown booking';
      } else {
        normalizedIgnoreCode = bookingResult.rows[0].code;
      }
    }
  }

  if (Object.keys(fields).length > 0) {
    return { invalid: fields };
  }

  return {
    date,
    time,
    shootStartMin,
    pkg,
    makeupArtist,
    photographer,
    room,
    ignoreBookingCode: normalizedIgnoreCode,
  };
}

async function loadBusyBlocks(date, ignoreBookingCode, db = pool) {
  const settingsResult = await db.query('SELECT opens_at, closes_at FROM studio_settings WHERE id = 1');
  const staffBusyResult = await db.query(
    `SELECT sb.staff_id, u.name AS staff_name, sb.starts_at, sb.ends_at, sb.reason
     FROM staff_busy_slots sb
     JOIN users u ON u.id = sb.staff_id
     WHERE sb.work_date = $1`,
    [date],
  );
  const bookingsResult = await db.query(
    `SELECT b.code, b.shoot_start, b.shoot_end, b.photographer_id, pu.name AS photographer_name,
            b.makeup_start, b.makeup_end, b.makeup_staff_id, mu.name AS makeup_staff_name,
            b.room_id, r.name AS room_name
     FROM bookings b
     JOIN users pu ON pu.id = b.photographer_id
     LEFT JOIN users mu ON mu.id = b.makeup_staff_id
     LEFT JOIN rooms r ON r.id = b.room_id
     WHERE b.shoot_date = $1
       AND b.status = 'Đã đặt lịch'
       AND ($2::text IS NULL OR b.code <> $2)`,
    [date, ignoreBookingCode],
  );

  const settings = settingsResult.rows[0];
  const opensMin = dbTimeToMinutes(settings.opens_at);
  const closesMin = dbTimeToMinutes(settings.closes_at);
  const blocks = [];

  for (const row of staffBusyResult.rows) {
    blocks.push({
      resourceId: row.staff_id,
      resourceName: row.staff_name,
      startMin: dbTimeToMinutes(row.starts_at),
      endMin: dbTimeToMinutes(row.ends_at),
      start: formatMinutes(dbTimeToMinutes(row.starts_at)),
      end: formatMinutes(dbTimeToMinutes(row.ends_at)),
      reason: row.reason,
      bookingId: null,
    });
  }

  for (const row of bookingsResult.rows) {
    const shootStartMin = dbTimeToMinutes(row.shoot_start);
    const shootEndMin = dbTimeToMinutes(row.shoot_end);
    const reason = `Đặt lịch ${row.code}`;

    blocks.push({
      resourceId: row.photographer_id,
      resourceName: row.photographer_name,
      startMin: shootStartMin,
      endMin: shootEndMin,
      start: formatMinutes(shootStartMin),
      end: formatMinutes(shootEndMin),
      reason,
      bookingId: row.code,
    });

    if (row.makeup_staff_id && row.makeup_start && row.makeup_end) {
      const makeupStartMin = dbTimeToMinutes(row.makeup_start);
      const makeupEndMin = dbTimeToMinutes(row.makeup_end);
      blocks.push({
        resourceId: row.makeup_staff_id,
        resourceName: row.makeup_staff_name,
        startMin: makeupStartMin,
        endMin: makeupEndMin,
        start: formatMinutes(makeupStartMin),
        end: formatMinutes(makeupEndMin),
        reason,
        bookingId: row.code,
      });
    }

    if (row.room_id) {
      blocks.push({
        resourceId: row.room_id,
        resourceName: row.room_name,
        startMin: shootStartMin,
        endMin: shootEndMin,
        start: formatMinutes(shootStartMin),
        end: formatMinutes(shootEndMin),
        reason,
        bookingId: row.code,
      });
    }
  }

  return { opensMin, closesMin, blocks };
}

function evaluateSlot(shootStartMin, context, schedule) {
  const { pkg, makeupArtist, photographer, room } = context;
  const { opensMin, closesMin, blocks } = schedule;

  const makeupStartMin = shootStartMin - pkg.makeup_minutes;
  const makeupEndMin = shootStartMin;
  const shootEndMin = shootStartMin + pkg.shoot_minutes;
  const earliestMin = pkg.makeup_minutes > 0 ? makeupStartMin : shootStartMin;

  const conflicts = [];

  if (earliestMin < opensMin || shootEndMin > closesMin) {
    const opensStr = formatMinutes(opensMin);
    const closesStr = formatMinutes(closesMin);
    conflicts.push({
      resourceId: 'studio',
      resourceName: 'Studio',
      start: opensStr,
      end: closesStr,
      reason: `Ngoài giờ mở cửa ${opensStr}–${closesStr}`,
      bookingId: null,
    });
  }

  for (const block of blocks) {
    if (
      makeupArtist &&
      pkg.makeup_minutes > 0 &&
      block.resourceId === makeupArtist.id &&
      intervalsOverlap(makeupStartMin, makeupEndMin, block.startMin, block.endMin)
    ) {
      conflicts.push({
        resourceId: block.resourceId,
        resourceName: block.resourceName,
        start: block.start,
        end: block.end,
        reason: block.reason,
        bookingId: block.bookingId,
      });
    }

    if (
      block.resourceId === photographer.id &&
      intervalsOverlap(shootStartMin, shootEndMin, block.startMin, block.endMin)
    ) {
      conflicts.push({
        resourceId: block.resourceId,
        resourceName: block.resourceName,
        start: block.start,
        end: block.end,
        reason: block.reason,
        bookingId: block.bookingId,
      });
    }

    if (
      room &&
      block.resourceId === room.id &&
      intervalsOverlap(shootStartMin, shootEndMin, block.startMin, block.endMin)
    ) {
      conflicts.push({
        resourceId: block.resourceId,
        resourceName: block.resourceName,
        start: block.start,
        end: block.end,
        reason: block.reason,
        bookingId: block.bookingId,
      });
    }
  }

  return {
    conflicts,
    makeup: makeupArtist && pkg.makeup_minutes > 0
      ? {
          start: formatMinutes(makeupStartMin),
          end: formatMinutes(makeupEndMin),
          staffId: makeupArtist.id,
          staffName: makeupArtist.name,
        }
      : null,
    shoot: {
      start: formatMinutes(shootStartMin),
      end: formatMinutes(shootEndMin),
      staffId: photographer.id,
      staffName: photographer.name,
      roomId: room ? room.id : null,
      roomName: room ? room.name : null,
    },
  };
}

function buildSuggestionText(timeStr, slot) {
  const shootPart = slot.shoot.roomName
    ? `chụp ${slot.shoot.start}–${slot.shoot.end} với ${slot.shoot.staffName} tại ${slot.shoot.roomName}`
    : `chụp ${slot.shoot.start}–${slot.shoot.end} với ${slot.shoot.staffName}`;

  if (slot.makeup) {
    return `${timeStr}: trang điểm ${slot.makeup.start}–${slot.makeup.end} với ${slot.makeup.staffName}, ${shootPart}.`;
  }
  return `${timeStr}: ${shootPart}.`;
}

function buildFreeExplanation(timeStr, slot) {
  const shootTarget = slot.shoot.roomName
    ? `${slot.shoot.staffName} và ${slot.shoot.roomName}`
    : slot.shoot.staffName;

  if (slot.makeup) {
    return `${timeStr} trống: ${slot.makeup.staffName} rảnh ${slot.makeup.start}–${slot.makeup.end}, ${shootTarget} rảnh ${slot.shoot.start}–${slot.shoot.end}.`;
  }
  return `${timeStr} trống: ${shootTarget} rảnh ${slot.shoot.start}–${slot.shoot.end}.`;
}

function formatSuggestionRanges(suggestions) {
  const ranges = [];
  let startTime = suggestions[0].time;
  let endTime = suggestions[0].time;
  let prevMin = parseTimeMinutes(startTime);

  for (let i = 1; i < suggestions.length; i += 1) {
    const currTime = suggestions[i].time;
    const currMin = parseTimeMinutes(currTime);
    if (currMin === prevMin + 60) {
      endTime = currTime;
    } else {
      ranges.push(startTime === endTime ? startTime : `${startTime}–${endTime}`);
      startTime = currTime;
      endTime = currTime;
    }
    prevMin = currMin;
  }

  ranges.push(startTime === endTime ? startTime : `${startTime}–${endTime}`);
  return ranges.join(', ');
}

function buildClashExplanation(timeStr, pkg, evaluation, suggestions) {
  const pkgName = shortPackageName(pkg.name);
  const first = evaluation.conflicts[0];
  let sentence;

  if (first.resourceId === 'studio') {
    sentence = `${timeStr} bị trùng vì ngoài giờ mở cửa studio (${first.start}–${first.end}).`;
  } else if (evaluation.makeup && first.resourceId === evaluation.makeup.staffId) {
    sentence = `${timeStr} bị trùng vì ${first.resourceName} bận ${first.start}–${first.end}, mà gói ${pkgName} cần trang điểm ${evaluation.makeup.start}–${evaluation.makeup.end}.`;
  } else {
    const details = evaluation.conflicts
      .map((c) => `${c.resourceName} bận ${c.start}–${c.end}`)
      .join(', ');
    sentence = `${timeStr} bị trùng vì ${details}.`;
  }

  if (suggestions.length === 0) {
    return `${sentence} Không còn khung giờ trống nào khác trong ngày.`;
  }
  if (pkg.id === 'pkg-tn-nhom') {
    const range = formatSuggestionRanges(suggestions);
    return `${sentence} Các giờ bắt đầu ${range} còn trống trong ngày.`;
  }
  return sentence;
}

async function checkClash(input, { client = pool } = {}) {
  const context = await validateAndLoadContext(input, client);
  if (context.invalid) {
    return { invalid: context.invalid };
  }

  const schedule = await loadBusyBlocks(context.date, context.ignoreBookingCode, client);
  const requested = evaluateSlot(context.shootStartMin, context, schedule);

  if (requested.conflicts.length === 0) {
    const slot = {
      makeup: requested.makeup,
      shoot: requested.shoot,
    };
    return {
      clash: false,
      explanation: buildFreeExplanation(context.time, slot),
      conflicts: [],
      suggestions: [],
      slot,
    };
  }

  const suggestions = [];
  const firstHourMin = Math.ceil(schedule.opensMin / 60) * 60;
  for (let candidateMin = firstHourMin; candidateMin <= schedule.closesMin; candidateMin += 60) {
    const candidate = evaluateSlot(candidateMin, context, schedule);
    if (candidate.conflicts.length === 0) {
      const candidateTime = formatMinutes(candidateMin);
      const slot = {
        makeup: candidate.makeup,
        shoot: candidate.shoot,
      };
      suggestions.push({
        time: candidateTime,
        text: buildSuggestionText(candidateTime, slot),
        makeup: slot.makeup,
        shoot: slot.shoot,
      });
    }
  }

  return {
    clash: true,
    explanation: buildClashExplanation(
      context.time,
      context.pkg,
      requested,
      suggestions,
    ),
    conflicts: requested.conflicts,
    suggestions,
  };
}

module.exports = { checkClash };
