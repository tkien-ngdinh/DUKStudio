# Schedule & Clash Check API Contract (04-schedule.md)

Specification of the daily studio schedule (staff, rooms, opening hours, busy blocks) and the clash check that explains in plain text why a requested slot does not work and proposes open slots (serving Steps G5 and G10).

---

## 1. Daily Schedule (GET /api/schedule)

Retrieves the staff members, studio rooms, opening hours and every busy block of one day, so the admin can see the whole day before proposing a time in chat.

- **Endpoint**: `GET /api/schedule?date=YYYY-MM-DD`
- **Permissions**: Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Query Parameters**:
  - `date` (string, required): Day to load, format `YYYY-MM-DD`.
- **Response Fields**:
  - `date` (string): The requested day.
  - `openingHours` (object): `{start, end}` in `HH:MM`, from the studio settings (G11).
  - `staff` (array): `{id, name, role}` where `role` is `makeup` or `photographer`.
  - `rooms` (array): `{id, name}`.
  - `staff` lists every person the clash check can pick, including seeded photographer Khoa (`u-staff3`).
  - `busy` (array): `{resourceId, resourceName, start, end, reason, bookingId}`, one entry per busy block of a staff member or room. `bookingId` is `null` for a block that is not a booking (e.g. lunch break).

### Success Example (200 OK)

The fresh PA#4 seed has no bookings or lunch block. It contains Mai's non-booking busy block from 08:00–12:00; all rooms and other staff are free on 2026-10-24.

```http
GET /api/schedule?date=2026-10-24
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"date": "2026-10-24", "openingHours": {"start": "08:00", "end": "19:00"}, "staff": [{"id": "u-mai", "name": "Mai", "role": "makeup"}, {"id": "u-tuan", "name": "Tuấn", "role": "photographer"}, {"id": "u-staff3", "name": "Khoa", "role": "photographer"}], "rooms": [{"id": "room-a", "name": "Phòng A"}, {"id": "room-b", "name": "Phòng B"}], "busy": [{"resourceId": "u-mai", "resourceName": "Mai", "start": "08:00", "end": "12:00", "reason": "Trang điểm nhóm 4 người", "bookingId": null}]}
```

### Missing Date Example (400 Bad Request)

```http
GET /api/schedule
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid schedule query", "fields": {"date": "Date is required in format YYYY-MM-DD"}}}
```

---

## 2. Clash Check (POST /api/schedule/clash-check)

Checks whether the make-up artist, photographer and room are all free for a requested shoot, and answers with a plain-text explanation (never only a flag) plus open alternative slots.

- **Endpoint**: `POST /api/schedule/clash-check`
- **Permissions**: Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `date` (string, required): Shoot day, format `YYYY-MM-DD`.
  - `time` (string, required): Shoot start, format `HH:MM`.
  - `packageId` (string, required): The package decides the make-up and shoot lengths, read from the package data (`makeupMinutes`, `shootMinutes`). Make-up always ends when the shoot starts:
    - Premium (`pkg-tn-premium`): 60 min of make-up, 120-min shoot, Phòng B;
    - Nhóm (`pkg-tn-nhom`): 60 min of group make-up, 180-min shoot, Phòng A;
    - Cơ bản (`pkg-tn-co-ban`) and Chân dung (`pkg-chan-dung`): no make-up, 60-min shoot, Phòng A;
    - Kỷ yếu (`pkg-ky-yeu`): no make-up, 180-min shoot at the school, no room.
  - `makeupArtistId` (string, required when the package has make-up): Staff id with role `makeup`.
  - `photographerId` (string, required): Staff id with role `photographer`.
  - `roomId` (string, required when the package uses a room): Must be the package's room; another room answers `400` with `fields.roomId`.
  - `ignoreBookingId` (string, optional): The booking being rescheduled (G10). Its own busy blocks are left out, so moving it within or next to its current time does not clash with itself. This is the same check `PATCH /api/bookings/:id` runs (`05-bookings.md`). An id that does not exist answers `400` with `fields.ignoreBookingId`.
- **Rules**:
  - A start that puts the make-up before opening or the end of the shoot after closing is a clash: `conflicts` then holds an entry with `resourceId` `studio` and the opening hours.
  - When no other start of the same day is free, `suggestions` is `[]` and `explanation` says so in words.
- **400 field messages** (one per wrong field): `date`, `time` as in the example below; `packageId` "Unknown package"; `makeupArtistId` "Staff <id> is not a make-up artist"; `photographerId` "Staff <id> is not a photographer"; `roomId` "This package requires <room name> (<room id>)"; a missing id "… is required"; an unknown id "Unknown …"; `ignoreBookingId` "Unknown booking".
- **Response Fields**:
  - `clash` (boolean): `true` when at least one resource is busy.
  - `explanation` (string): One plain-text sentence saying why the slot clashes or that it is free.
  - `conflicts` (array): `{resourceId, resourceName, start, end, reason, bookingId}` for each busy block that overlaps the request. Empty when `clash` is `false`.
  - `suggestions` (array): Open slots on the same day. Candidate start times are on the hour, and the whole make-up + shoot block must fit inside opening hours. Each item is `{time, text, makeup: {start, end, staffId, staffName}, shoot: {start, end, staffId, staffName, roomId, roomName}}`. Empty when `clash` is `false`.
  - `slot` (object, only when `clash` is `false`): The requested slot itself, `{makeup: {start, end, staffId, staffName}, shoot: {start, end, staffId, staffName, roomId, roomName}}`, in the same shape as a suggestion, so the admin can propose it in chat (`POST /api/conversations/:id/propose-time`). `makeup` is `null` when the package has no make-up; `roomId` and `roomName` are `null` when the package uses no room. Not present when `clash` is `true`.

### Clash Example (200 OK)

A 09:00 Premium shoot needs make-up 08:00–09:00, which overlaps the seeded Mai busy block. With no other bookings on the fresh seed, 13:00 through 17:00 are free starts; 14:00 is one example.

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "time": "09:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"clash": true, "explanation": "09:00 bị trùng vì Mai bận 08:00–12:00, mà gói Premium cần trang điểm 08:00–09:00.", "conflicts": [{"resourceId": "u-mai", "resourceName": "Mai", "start": "08:00", "end": "12:00", "reason": "Trang điểm nhóm 4 người", "bookingId": null}], "suggestions": [{"time": "13:00", "text": "13:00: trang điểm 12:00–13:00 với Mai, chụp 13:00–15:00 với Tuấn tại Phòng B.", "makeup": {"start": "12:00", "end": "13:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "13:00", "end": "15:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}, {"time": "14:00", "text": "14:00: trang điểm 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.", "makeup": {"start": "13:00", "end": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "14:00", "end": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}, {"time": "15:00", "text": "15:00: trang điểm 14:00–15:00 với Mai, chụp 15:00–17:00 với Tuấn tại Phòng B.", "makeup": {"start": "14:00", "end": "15:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "15:00", "end": "17:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}, {"time": "16:00", "text": "16:00: trang điểm 15:00–16:00 với Mai, chụp 16:00–18:00 với Tuấn tại Phòng B.", "makeup": {"start": "15:00", "end": "16:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "16:00", "end": "18:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}, {"time": "17:00", "text": "17:00: trang điểm 16:00–17:00 với Mai, chụp 17:00–19:00 với Tuấn tại Phòng B.", "makeup": {"start": "16:00", "end": "17:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "17:00", "end": "19:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}]}
```

### No Clash Example (200 OK)

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "time": "14:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"clash": false, "explanation": "14:00 trống: Mai rảnh 13:00–14:00, Tuấn và Phòng B rảnh 14:00–16:00.", "conflicts": [], "suggestions": [], "slot": {"makeup": {"start": "13:00", "end": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "14:00", "end": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}}
```

### Reschedule Check Example (200 OK)

This stateful example uses `GS-1024`. It becomes a blocking booking only after the signed deposit succeeds. Moving the 14:00 shoot one hour later would overlap its own 14:00–16:00 block; `ignoreBookingId` excludes that booking, so the new slot is free.

The prerequisite calls and gateway-only step are listed in this file so the walkthrough does not rely on PA#3 state:

```text
POST /api/conversations/c-linh-06/propose-time
{"date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B"}
-> 200 OK, proposal prop-01
POST /api/conversations/c-linh-06/respond-proposal
{"decision":"accept","proposalId":"prop-01"}
-> 200 OK
POST /api/bookings
{"conversationId":"c-linh-06"}
-> 201 Created, booking GS-1024
POST /api/payments/deposit
{"bookingId":"GS-1024","paymentMethod":"vnpay"}
-> 200 OK, transaction tx-dep-1024
POST /api/payments/vnpay/return (signed for tx-dep-1024)
-> 200 OK, booking GS-1024 becomes Đã đặt lịch
```

The signed VNPay result is non-executable in the fresh-seed contract checker.

```text
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "time": "15:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b", "ignoreBookingId": "GS-1024"}

HTTP/1.1 200 OK
Content-Type: application/json

{"clash": false, "explanation": "15:00 trống: Mai rảnh 14:00–15:00, Tuấn và Phòng B rảnh 15:00–17:00.", "conflicts": [], "suggestions": [], "slot": {"makeup": {"start": "14:00", "end": "15:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "15:00", "end": "17:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}}
```

### Missing Fields Example (400 Bad Request)

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid clash check payload", "fields": {"date": "Date is required in format YYYY-MM-DD", "time": "Time is required in format HH:MM"}}}
```

### Wrong Room Example (400 Bad Request)

Premium is shot in Phòng B; asking with Phòng A is refused before any clash check.

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "time": "14:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-a"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid clash check payload", "fields": {"roomId": "This package requires Phòng B (room-b)"}}}
```

### Group Package Clash Example (200 OK)

A 12:30 Nhóm shoot needs group make-up 11:30–12:30, which overlaps Mai's seeded 08:00–12:00 busy block. With no other busy resources on the fresh seed, 13:00–16:00 are available alternatives.

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "time": "12:30", "packageId": "pkg-tn-nhom", "makeupArtistId": "u-mai", "photographerId": "u-staff3", "roomId": "room-a"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"clash": true, "explanation": "12:30 bị trùng vì Mai bận 08:00–12:00, mà gói Nhóm cần trang điểm 11:30–12:30. Các giờ bắt đầu 13:00–16:00 còn trống trong ngày.", "conflicts": [{"resourceId": "u-mai", "resourceName": "Mai", "start": "08:00", "end": "12:00", "reason": "Trang điểm nhóm 4 người", "bookingId": null}], "suggestions": [{"time": "13:00", "text": "13:00: trang điểm 12:00–13:00 với Mai, chụp 13:00–16:00 với Khoa tại Phòng A.", "makeup": {"start": "12:00", "end": "13:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "13:00", "end": "16:00", "staffId": "u-staff3", "staffName": "Khoa", "roomId": "room-a", "roomName": "Phòng A"}}, {"time": "14:00", "text": "14:00: trang điểm 13:00–14:00 với Mai, chụp 14:00–17:00 với Khoa tại Phòng A.", "makeup": {"start": "13:00", "end": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "14:00", "end": "17:00", "staffId": "u-staff3", "staffName": "Khoa", "roomId": "room-a", "roomName": "Phòng A"}}, {"time": "15:00", "text": "15:00: trang điểm 14:00–15:00 với Mai, chụp 15:00–18:00 với Khoa tại Phòng A.", "makeup": {"start": "14:00", "end": "15:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "15:00", "end": "18:00", "staffId": "u-staff3", "staffName": "Khoa", "roomId": "room-a", "roomName": "Phòng A"}}, {"time": "16:00", "text": "16:00: trang điểm 15:00–16:00 với Mai, chụp 16:00–19:00 với Khoa tại Phòng A.", "makeup": {"start": "15:00", "end": "16:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "16:00", "end": "19:00", "staffId": "u-staff3", "staffName": "Khoa", "roomId": "room-a", "roomName": "Phòng A"}}]}
```

### Access Denied Example (403 Forbidden)

Returned when a non-admin account (e.g., customer Linh) runs a clash check.

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"date": "2026-10-24", "time": "09:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Admin role required"}}
```

### Missing Token Example (401 Unauthorized)

```http
POST /api/schedule/clash-check
Content-Type: application/json

{"date": "2026-10-24", "time": "09:00", "packageId": "pkg-tn-premium", "makeupArtistId": "u-mai", "photographerId": "u-tuan", "roomId": "room-b"}
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHORIZED", "message": "Missing or invalid Bearer token"}}
```

---

## Changes

- **2026-11-25** (Hạ Uyên):
  - Initialized the schedule and clash check contract in `docs/api/04-schedule.md`.
  - Added `GET /api/schedule?date=YYYY-MM-DD` (staff, rooms, opening hours, busy blocks) and `POST /api/schedule/clash-check` (plain-text explanation, conflicts, suggested open slots).
  - Examples use the 2026-10-24 schedule from the team's mock data plan (before GS-1024 exists): Mai busy 08:00–12:00 for GS-1017 make-up plus lunch 12:00–13:00, Khoa and Phòng A busy 09:30–12:30 (GS-1017), Tuấn and Phòng A busy 16:30–17:30 (GS-1018). A 09:00 Premium shoot clashes and 14:00 is the only suggestion (make-up 13:00–14:00 with Mai, shoot 14:00–16:00 with Tuấn in Phòng B).

- **2026-11-26** (Hạ Uyên, for Diệp's review of PR #3):
  - `roomId` must be the package's room; another room answers `400` with `fields.roomId`. Before, any room was checked, so a Premium shoot could be checked and proposed in Phòng A. Added the "Wrong Room" example.
  - `makeupArtistId` must be staff with role `makeup` and `photographerId` staff with role `photographer`; otherwise `400` with a message on that field.
  - The make-up and shoot lengths come only from the package data. Nhóm now has 60 min of group make-up right before the shoot (it had no length, which the mock read as 0, so Mai was never checked for a group shoot). Added the "Group Package Clash" example, where the group make-up overlaps Mai's busy block.
  - Written down a rule the mock already applied: a start outside opening hours is a clash (`resourceId` `studio`).
  - New: when no other start of the day is free, `suggestions` is `[]` and the explanation ends with a sentence saying so, so G5 always says in words what to do next.
  - No front-end code calls these endpoints yet.

- **2026-11-28** (Hạ Uyên, before the G4/G5/G10 admin screens):
  - A clash check with `clash: false` now also returns `slot`, which holds the requested make-up and shoot windows with staff and room. Before, a free answer had only the `explanation` sentence. The catalog has no make-up or shoot lengths, so the admin screen could not build the `makeup` / `shoot` times that `POST /api/conversations/:id/propose-time` needs. "No Clash" example updated.
  - New optional body field `ignoreBookingId`. It leaves the booking being rescheduled out of the busy blocks, so the G10 reschedule form can check a new time before it sends `PATCH /api/bookings/:id` without the booking clashing with itself. PATCH already ran its check this way. An unknown id answers `400`. Added the "Reschedule Check" example (GS-1023 moved to 15:00 on 2026-10-17).

- **2026-12-09**:
  - Clarified R1 blocking rule for PA#4: only `Đã đặt lịch` bookings and seeded busy blocks (such as Mai's `08:00–12:00` on `2026-10-24`) block staff and rooms; `Chờ cọc 30%` bookings never block.
  - Note for fresh PA#4 seed: PA#4 seed includes Mai's busy block (`08:00–12:00` on `2026-10-24`), studio opening hours, staff, and rooms, with no pre-seeded bookings; examples referencing `GS-1017`, `GS-1018`, or `GS-1023` (e.g. `ignoreBookingId`) start with the prerequisite requests creating and confirming those bookings.

- **2026-12-10**:
  - Replaced the PA#3 schedule snapshot with the actual fresh-seed busy block (`bookingId: null`), corrected the clash suggestions to include all available starts, and updated the group-package result.
  - Reworked self-exclusion to use the locally set-up `GS-1024`; its blocking state is explicitly gated on a non-executable signed-deposit walkthrough.

- **2026-12-14** (Diệp):
  - Aligned Khoa's staff ID from `st-khoa` (leftover PA#3 mock ID) to `u-staff3` across `GET /api/schedule` and `POST /api/schedule/clash-check` so the contract matches `server/db/schema.sql` (`staff.user_id REFERENCES users(id)`), `server/scripts/seed.js` (`u-staff3`), and the `staff3` demo login.
