"use strict";

const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");

const pool = require("../src/db/pool");
const { resetDb, startApp } = require("./helpers");

const seedDay = "2026-10-24";

beforeEach(() => resetDb());

test("R1 clash-check requires Admin authentication", async (t) => {
  const { api, login } = await startApp(t);
  const [linh, tuan] = await Promise.all([login("linh"), login("tuan")]);
  const payload = {
    date: seedDay,
    time: "09:00",
    packageId: "pkg-tn-premium",
    makeupArtistId: "u-mai",
    photographerId: "u-tuan",
    roomId: "room-b",
  };

  const unauth = await api()("/schedule/clash-check", { method: "POST", body: payload });
  assert.equal(unauth.status, 401);
  assert.equal(unauth.body.error.code, "UNAUTHORIZED");

  for (const token of [linh, tuan]) {
    const forbidden = await api(token)("/schedule/clash-check", { method: "POST", body: payload });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, "FORBIDDEN");
  }
});

test("R1 clash-check detects Mai 08:00-12:00 seeded busy block and suggests open slots", async (t) => {
  const { api, login } = await startApp(t);
  const post = api(await login("thao"));

  const res = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "09:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.clash, true);
  assert.equal(res.body.slot, undefined);
  assert.match(res.body.explanation, /Mai/u);
  assert.match(res.body.explanation, /08:00[–-]12:00/u);
  assert.deepEqual(res.body.conflicts, [
    {
      resourceId: "u-mai",
      resourceName: "Mai",
      start: "08:00",
      end: "12:00",
      reason: "Trang điểm nhóm 4 người",
      bookingId: null,
    },
  ]);

  assert.deepEqual(
    res.body.suggestions.map((s) => s.time),
    ["13:00", "14:00", "15:00", "16:00", "17:00"],
  );
  const slot1400 = res.body.suggestions.find((s) => s.time === "14:00");
  assert.deepEqual(slot1400.makeup, {
    start: "13:00",
    end: "14:00",
    staffId: "u-mai",
    staffName: "Mai",
  });
  assert.deepEqual(slot1400.shoot, {
    start: "14:00",
    end: "16:00",
    staffId: "u-tuan",
    staffName: "Tuấn",
    roomId: "room-b",
    roomName: "Phòng B",
  });
});

test("R1 clash-check accepts free slot and returns slot details", async (t) => {
  const { api, login } = await startApp(t);
  const post = api(await login("thao"));

  const premium = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "14:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    },
  });

  assert.equal(premium.status, 200);
  assert.equal(premium.body.clash, false);
  assert.deepEqual(premium.body.conflicts, []);
  assert.deepEqual(premium.body.suggestions, []);
  assert.deepEqual(premium.body.slot, {
    makeup: {
      start: "13:00",
      end: "14:00",
      staffId: "u-mai",
      staffName: "Mai",
    },
    shoot: {
      start: "14:00",
      end: "16:00",
      staffId: "u-tuan",
      staffName: "Tuấn",
      roomId: "room-b",
      roomName: "Phòng B",
    },
  });

  const kyYeu = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "09:00",
      packageId: "pkg-ky-yeu",
      photographerId: "u-staff3",
    },
  });

  assert.equal(kyYeu.status, 200);
  assert.equal(kyYeu.body.clash, false);
  assert.deepEqual(kyYeu.body.slot, {
    makeup: null,
    shoot: {
      start: "09:00",
      end: "12:00",
      staffId: "u-staff3",
      staffName: "Khoa",
      roomId: null,
      roomName: null,
    },
  });
});

test("R1 clash-check excludes ignoreBookingId and rejects unknown ignoreBookingId", async (t) => {
  await pool.query(
    `INSERT INTO proposals (
      id, conversation_id, shoot_date, shoot_start, shoot_end,
      photographer_id, makeup_start, makeup_end, makeup_staff_id, room_id, status
    ) VALUES (
      'prop-g5-test', 'c-linh-06', $1, '14:00', '16:00',
      'u-tuan', '13:00', '14:00', 'u-mai', 'room-b', 'agreed'
    )`,
    [seedDay],
  );
  const { rows } = await pool.query(
    `INSERT INTO bookings (
      conversation_id, proposal_id, customer_id, package_id,
      shoot_date, shoot_start, shoot_end, photographer_id,
      makeup_start, makeup_end, makeup_staff_id, room_id,
      status, total_vnd, deposit_vnd, remaining_vnd, max_select
    ) VALUES (
      'c-linh-06', 'prop-g5-test', 'u-linh', 'pkg-tn-premium',
      $1, '14:00', '16:00', 'u-tuan',
      '13:00', '14:00', 'u-mai', 'room-b',
      'Đã đặt lịch', 1800000, 540000, 1260000, 30
    ) RETURNING code`,
    [seedDay],
  );
  const bookingCode = rows[0].code;

  const { api, login } = await startApp(t);
  const post = api(await login("thao"));

  const withConflict = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "15:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    },
  });
  assert.equal(withConflict.status, 200);
  assert.equal(withConflict.body.clash, true);
  assert.ok(withConflict.body.conflicts.every((c) => c.bookingId === bookingCode));

  const ignored = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "15:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
      ignoreBookingId: bookingCode,
    },
  });
  assert.equal(ignored.status, 200);
  assert.equal(ignored.body.clash, false);
  assert.deepEqual(ignored.body.conflicts, []);
  assert.deepEqual(ignored.body.slot.shoot, {
    start: "15:00",
    end: "17:00",
    staffId: "u-tuan",
    staffName: "Tuấn",
    roomId: "room-b",
    roomName: "Phòng B",
  });

  const unknownIgnore = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "15:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
      ignoreBookingId: "GS-9999",
    },
  });
  assert.equal(unknownIgnore.status, 400);
  assert.equal(unknownIgnore.body.error.code, "BAD_REQUEST");
  assert.equal(unknownIgnore.body.error.fields.ignoreBookingId, "Unknown booking");
});

test("R1 clash-check returns 400 field errors for invalid payload", async (t) => {
  const { api, login } = await startApp(t);
  const post = api(await login("thao"));

  const missingDateAndTime = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-mai",
      photographerId: "u-tuan",
      roomId: "room-b",
    },
  });
  assert.equal(missingDateAndTime.status, 400);
  assert.equal(missingDateAndTime.body.error.code, "BAD_REQUEST");
  assert.deepEqual(missingDateAndTime.body.error.fields, {
    date: "Date is required in format YYYY-MM-DD",
    time: "Time is required in format HH:MM",
  });

  const wrongRoomAndStaff = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "14:00",
      packageId: "pkg-tn-premium",
      makeupArtistId: "u-tuan",
      photographerId: "u-mai",
      roomId: "room-a",
    },
  });
  assert.equal(wrongRoomAndStaff.status, 400);
  assert.equal(wrongRoomAndStaff.body.error.code, "BAD_REQUEST");
  assert.deepEqual(wrongRoomAndStaff.body.error.fields, {
    makeupArtistId: "Staff u-tuan is not a make-up artist",
    photographerId: "Staff u-mai is not a photographer",
    roomId: "This package requires Phòng B (room-b)",
  });

  const unknownPkg = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "14:00",
      packageId: "pkg-missing",
      photographerId: "u-tuan",
    },
  });
  assert.equal(unknownPkg.status, 400);
  assert.equal(unknownPkg.body.error.code, "BAD_REQUEST");
  assert.equal(unknownPkg.body.error.fields.packageId, "Unknown package");
});

test("R1 clash-check rejects NUL bytes in string IDs with 400 BAD_REQUEST", async (t) => {
  const { api, login } = await startApp(t);
  const post = api(await login("thao"));
  const baseBody = {
    date: seedDay,
    time: "14:00",
    packageId: "pkg-tn-premium",
    makeupArtistId: "u-mai",
    photographerId: "u-tuan",
    roomId: "room-b",
  };

  for (const field of [
    "packageId",
    "photographerId",
    "makeupArtistId",
    "roomId",
    "ignoreBookingId",
  ]) {
    const res = await post("/schedule/clash-check", {
      method: "POST",
      body: {
        ...baseBody,
        [field]: `${baseBody[field] ?? "GS-1024"}\0`,
      },
    });
    assert.equal(res.status, 400, `Expected 400 for NUL byte in ${field}`);
    assert.equal(res.body.error.code, "BAD_REQUEST");
    assert.equal(typeof res.body.error.fields[field], "string");
    assert.ok(res.body.error.fields[field].length > 0);
  }
});

test("R1 clash-check rejects non-empty inapplicable makeupArtistId and roomId while allowing empty or null", async (t) => {
  const { api, login } = await startApp(t);
  const post = api(await login("thao"));

  const kyYeuInvalid = await post("/schedule/clash-check", {
    method: "POST",
    body: {
      date: seedDay,
      time: "09:00",
      packageId: "pkg-ky-yeu",
      makeupArtistId: "u-tuan",
      photographerId: "u-staff3",
      roomId: "room-b",
    },
  });
  assert.equal(kyYeuInvalid.status, 400);
  assert.equal(kyYeuInvalid.body.error.code, "BAD_REQUEST");
  assert.equal(typeof kyYeuInvalid.body.error.fields.makeupArtistId, "string");
  assert.equal(typeof kyYeuInvalid.body.error.fields.roomId, "string");

  for (const packageId of ["pkg-tn-co-ban", "pkg-chan-dung"]) {
    const noMakeupInvalid = await post("/schedule/clash-check", {
      method: "POST",
      body: {
        date: seedDay,
        time: "09:00",
        packageId,
        makeupArtistId: "unknown-id",
        photographerId: "u-tuan",
        roomId: "room-a",
      },
    });
    assert.equal(
      noMakeupInvalid.status,
      400,
      `Expected 400 for inapplicable makeupArtistId on ${packageId}`,
    );
    assert.equal(noMakeupInvalid.body.error.code, "BAD_REQUEST");
    assert.equal(typeof noMakeupInvalid.body.error.fields.makeupArtistId, "string");
  }

  for (const emptyValue of [undefined, null, ""]) {
    const kyYeuBody = {
      date: seedDay,
      time: "09:00",
      packageId: "pkg-ky-yeu",
      photographerId: "u-staff3",
    };
    const coBanBody = {
      date: seedDay,
      time: "09:00",
      packageId: "pkg-tn-co-ban",
      photographerId: "u-tuan",
      roomId: "room-a",
    };
    if (emptyValue !== undefined) {
      kyYeuBody.makeupArtistId = emptyValue;
      kyYeuBody.roomId = emptyValue;
      coBanBody.makeupArtistId = emptyValue;
    }

    const kyYeuOk = await post("/schedule/clash-check", { method: "POST", body: kyYeuBody });
    assert.equal(kyYeuOk.status, 200);
    assert.equal(kyYeuOk.body.clash, false);
    assert.equal(kyYeuOk.body.slot.makeup, null);
    assert.equal(kyYeuOk.body.slot.shoot.roomId, null);

    const coBanOk = await post("/schedule/clash-check", { method: "POST", body: coBanBody });
    assert.equal(coBanOk.status, 200);
    assert.equal(coBanOk.body.clash, false);
    assert.equal(coBanOk.body.slot.makeup, null);
  }
});

test("R1 clash-check route hardening rejects unknown keys, __proto__, non-object arrays, and enforces exact 403 message", async (t) => {
  const { api, login } = await startApp(t);
  const [thao, linh, tuan] = await Promise.all([login("thao"), login("linh"), login("tuan")]);
  const validBody = {
    date: seedDay,
    time: "14:00",
    packageId: "pkg-tn-premium",
    makeupArtistId: "u-mai",
    photographerId: "u-tuan",
    roomId: "room-b",
  };

  for (const token of [linh, tuan]) {
    const forbidden = await api(token)("/schedule/clash-check", {
      method: "POST",
      body: validBody,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, "FORBIDDEN");
    assert.equal(forbidden.body.error.message, "Access denied. Admin role required");
  }

  const unknownKey = await api(thao)("/schedule/clash-check", {
    method: "POST",
    body: { ...validBody, undocumentedField: "hack" },
  });
  assert.equal(unknownKey.status, 400);
  assert.equal(unknownKey.body.error.code, "BAD_REQUEST");
  assert.equal(typeof unknownKey.body.error.fields.undocumentedField, "string");

  const protoRes = await api(thao)("/schedule/clash-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(validBody).replace(/\}$/u, ',"__proto__":{"admin":true}}'),
  });
  assert.equal(protoRes.status, 400);
  assert.equal(protoRes.body.error.code, "BAD_REQUEST");
  assert.equal(typeof protoRes.body.error.fields.__proto__, "string");

  const arrayRes = await api(thao)("/schedule/clash-check", {
    method: "POST",
    body: [],
  });
  assert.equal(arrayRes.status, 400);
  assert.equal(arrayRes.body.error.code, "BAD_REQUEST");
  assert.equal(typeof arrayRes.body.error.fields.body, "string");
});
