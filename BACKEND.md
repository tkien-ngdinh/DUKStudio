# GradStudio backend

Product name: **GradStudio**. Team project name: **DUKStudio**.

## 1. Team

| Name | Student ID |
| --- | --- |
| Nguyễn Đình Trung Kiên | 24120195 |
| Nguyễn Thanh Hạ Uyên | 24120243 |
| Dương Thị Bích Diệp | 24120247 |

## 2. How to run it

Database: PostgreSQL 17, reached only through `DATABASE_URL`. Runtime: Node.js 22. Use a disposable database for `npm test`, because the test helpers reset its data.

```sh
cd server
rm -rf node_modules && npm ci --ignore-scripts
cp .env.example .env      # then set DATABASE_URL and a long random JWT_SECRET, and uncomment APP_NOW
npm test                  # against the empty database in DATABASE_URL
npm run seed              # creates the tables and loads the starting data; safe to run again
npm start                 # listens on PORT, API under /api
npm run reminders         # sends the reminders that are due at APP_NOW (R9)
```

`npm run seed` drops and recreates every table from `server/db/schema.sql`, so an empty and a seeded database end in the same state. The seed creates no booking; the first booking is `GS-1024`.

`server/.env.example` carries no active values: example values are commented out. Uncomment `APP_NOW` before `npm test` (with the live clock, two tests compare timestamps a few milliseconds apart and fail), `VNP_RETURN_URL` (and set `VNP_TMN_CODE`, `VNP_HASH_SECRET` and `VNP_URL`) before taking a payment, and `SMTP_HOST` and `SMTP_PORT` (and set `MAIL_FROM`) before `npm run reminders`. Do not leave `PORT=` or `APP_NOW=` empty: comment the line out instead.

Variables of `server/.env.example` (`server/src/config/env.js` is the only module that reads the environment):

| Variable | Meaning |
| --- | --- |
| `PORT` | Port the server listens on, on every interface. Default 3001. |
| `DATABASE_URL` | PostgreSQL connection URL. The only way the server finds the database. |
| `JWT_SECRET` | Secret that signs and verifies tokens. Required: the server stops with a message when it is missing or blank. |
| `APP_NOW` | Application "today" for the scheduling story, for example `2026-10-23T14:00` (Vietnam time, UTC+07:00). |
| `UPLOAD_DIR` | Folder for preview photos. Must be outside `server/src/`. Default `./uploads`. |
| `CORS_ORIGIN` | Listed in `.env.example` but not read by `server/src/config/env.js`: the server sends no CORS header at all, whatever the value (S3). The app uses the Vite proxy, so it needs no CORS. |
| `VNP_TMN_CODE` | VNPay sandbox terminal code. |
| `VNP_HASH_SECRET` | VNPay sandbox secret that signs requests and results. |
| `VNP_URL` | VNPay sandbox payment page URL. |
| `VNP_RETURN_URL` | Address the browser returns to after payment: `http://localhost:4173/thanh-toan/ket-qua`. |
| `SMTP_HOST` | Mail server for reminders (a local catcher such as Mailpit). |
| `SMTP_PORT` | SMTP port, 1-65535. |
| `SMTP_USER` | SMTP user; empty for the catcher. |
| `SMTP_PASS` | SMTP password; empty for the catcher. |
| `MAIL_FROM` | Sender address of the reminder e-mails. |

## 3. Demo accounts

The seed creates these accounts. The password is stored only as a bcryptjs hash in `users.password_hash`. The name in examples is what the contract writes in `{{token:<name>}}`.

| Name in examples | Role | E-mail | Password |
| --- | --- | --- | --- |
| `linh` | Customer | `linh@gradstudio.test` | `linh-demo` |
| `customer2` | Customer | `customer2@gradstudio.test` | `customer2-demo` |
| `thao` | Admin | `thao@gradstudio.test` | `thao-demo` |
| `mai` | Staff (make-up artist) | `mai@gradstudio.test` | `mai-demo` |
| `tuan` | Staff (photographer of GS-1024) | `tuan@gradstudio.test` | `tuan-demo` |
| `staff3` | Staff (not assigned to GS-1024) | `staff3@gradstudio.test` | `staff3-demo` |
| `superadmin` | Superadmin | `superadmin@gradstudio.test` | `superadmin-demo` |

## 4. Data model

Canonical schema: [`server/db/schema.sql`](server/db/schema.sql). Money is stored as integer VND (`*_vnd`). Booking codes are generated as `GS-` + (1023 + id), so the first booking is `GS-1024`.

| Table | Main fields | Links |
| --- | --- | --- |
| `users` | id, username, email, name, role (`customer`, `admin`, `staff`, `superadmin`), password_hash | Parent of `staff`, `conversations`, `bookings` |
| `staff` | user_id, specialty (`makeup`, `photographer`) | One row per staff user |
| `rooms` | id, name | Used by `packages`, `proposals`, `bookings` |
| `services`, `packages`, `extras`, `package_extras`, `accessories`, `sample_photos`, `catalog_reviews` | Catalogue: package `price_vnd`, minutes, `max_select` (1-30; the seed uses 10, 15 and 30) | `packages.service_id` to `services`; `packages.default_room_id` to `rooms`; `package_extras` links packages and extras |
| `studio_settings` | One row: opens_at, closes_at, reminder_hours_before (24) | Read when the reminder due time is computed |
| `staff_busy_slots` | staff_id and the busy date and times (Mai 08:00-12:00 on 24/10/2026) | `staff_id` to `staff` |
| `conversations` | id, customer_id, package_id, status (4 tabs) | `customer_id` to `users`; `conversation_extras` lists the chosen extras |
| `proposals` | id, conversation_id, date, times, photographer, make-up staff, room, status | `conversation_id` to `conversations` |
| `messages` | id, conversation_id, sender_id, body, proposal_id | `conversations`, `users`, `proposals` |
| `bookings` | id, code, conversation_id (unique), proposal_id, customer_id, package_id, shoot and make-up times, staff, room, status, `total_vnd`, `deposit_vnd`, `remaining_vnd`, max_select, final_link, cancel_reason, completed_at | `conversations`, `proposals`, `users`, `packages`, `staff`, `rooms` |
| `payments` | txn_ref, booking_id, kind (`deposit`, `remaining`), amount_vnd, status, payment_method, redirect_url, expires_at, provider_paid_at, created_at, processed_at | `booking_id` to `bookings`; unique index `payments_one_paid_per_kind` |
| `staff_jobs` | id, booking_id, staff_id, kind, status | `bookings`, `staff`; unique per booking and kind |
| `previews` | id, job_id, storage_name (made by the server), content_type, size_bytes | `job_id` to `staff_jobs` |
| `photo_selections`, `selected_photos` | booking_id, notes, submitted_at; the chosen preview ids | `bookings`, `previews` |
| `reminders` | id, booking_id (unique), due_at, sent_at | `booking_id` to `bookings` |

## 5. Rules and checks

How to read this section. The table gives the file that enforces each rule, the tests that prove it and the owner. The request blocks under the table show the check the way the contract examples do. A check that needs a state the seed does not have creates that state first through the API.

| ID | Owner | Enforced in | Tests (name starts with the ID) |
| --- | --- | --- | --- |
| R1 Clash check by person and room | Diệp | [`server/src/services/clash.js`](server/src/services/clash.js) (`checkClash`, `loadBusyBlocks`, `evaluateSlot`); [`server/src/routes/schedule.js`](server/src/routes/schedule.js) (`GET /api/schedule`, `POST /api/schedule/clash-check`) | [`server/test/r1-clash.test.js`](server/test/r1-clash.test.js): `R1 clash at 09:00 names Mai and 08:00-12:00`, `R1 free slot 13:00-14:00 is accepted`, `R1 cho_coc does not block`; [`server/test/r1-schedule-clash.test.js`](server/test/r1-schedule-clash.test.js) |
| R2 Booking only after the customer agrees | Diệp | [`server/src/routes/bookings.js`](server/src/routes/bookings.js) (`POST /api/bookings`); [`server/src/routes/conversations.js`](server/src/routes/conversations.js) (`proposeTime`, `respondProposal`) | [`server/test/r2-booking.test.js`](server/test/r2-booking.test.js): `R2 POST /api/bookings enforces auth, admin role, 400 validation, 404, and 409 conflicts`, `R2 POST /api/bookings creates GS-1024 from agreed proposal, links conversation, and blocks duplicate booking with 409` |
| R3 The server decides the money | Diệp | [`server/src/routes/bookings.js`](server/src/routes/bookings.js) (`calculateBookingPrice` on `POST /api/bookings`) | [`server/test/r3-pricing.test.js`](server/test/r3-pricing.test.js): `R3 fixed-price package (pkg-tn-premium) computes integer VND { total: 1800000, deposit: 540000, remaining: 1260000 }`, `R3 extras do not change fixed package price`, `R3 per-person package (pkg-ky-yeu) computes total = price * participantCount, 30% deposit, and 70% remaining as integer VND`, `R3 rejects or ignores client-supplied money/price fields on POST /api/bookings and never persists them` |
| R4 The deposit holds the slot, and only then | Uyên | [`server/src/routes/payments.js`](server/src/routes/payments.js) (`createCheckout`, `resolveDeposit`, `confirmSlot`); clash re-check in [`server/src/services/clash.js`](server/src/services/clash.js); reminder due time in [`server/src/services/reminder.js`](server/src/services/reminder.js) | [`server/test/r4-deposit.test.js`](server/test/r4-deposit.test.js): `R4 deposit success holds the slot`, `R4 slot taken in the meantime stays cho_coc and says why`, `R4 failed payment changes nothing`; [`server/test/r4-remaining.test.js`](server/test/r4-remaining.test.js) for the 70% payment |
| R5 Photo choice | Diệp | [`server/src/routes/gallery.js`](server/src/routes/gallery.js) (`POST /api/gallery/:id/select`, `requireBookingCustomer`, `validateSelectPayload`) | [`server/test/r5-gallery-select.test.js`](server/test/r5-gallery-select.test.js): `R5 only booking owner selects photos; unauthenticated gets 401 and non-owners get 403`, `R5 accepts only previews belonging to the same booking and rejects foreign or unknown preview IDs`, `R5 enforces maximum 30 photos on Premium package and package maxSelect 10 on Portrait package`; [`server/test/r5-r6-review.test.js`](server/test/r5-r6-review.test.js) |
| R6 Steps in order | Diệp | [`server/src/services/booking-state.js`](server/src/services/booking-state.js) (`BOOKING_TRANSITIONS`, `assertBookingTransition`, `loadBookingTransitionState`); enforced by [`server/src/routes/bookings.js`](server/src/routes/bookings.js), [`server/src/routes/gallery.js`](server/src/routes/gallery.js), [`server/src/routes/payments.js`](server/src/routes/payments.js) | [`server/test/r6-booking-state.test.js`](server/test/r6-booking-state.test.js): `R6 jump Cho coc 30% to Hoan thanh is refused with 409 and PATCH status override is refused, while valid full path completes with 200`, `R6 receive without final link is refused with 409 and succeeds with 200 once final link is attached`, `R6 receive without 70% payment is refused with 409 even when final link is attached, then succeeds after 70% payment`; [`server/test/r5-r6-review.test.js`](server/test/r5-r6-review.test.js) |
| R7 Changes and cancellations | Diệp | [`server/src/routes/bookings.js`](server/src/routes/bookings.js) (`PATCH /api/bookings/:id`, `lockScheduleResources`, `updatePaidRescheduleArtifacts`); [`server/src/services/clash.js`](server/src/services/clash.js) (`checkClash` with `ignoreBookingId`); [`server/src/services/booking-state.js`](server/src/services/booking-state.js) (`reschedule`, `cancel`) | [`server/test/r7-reschedule-cancel.test.js`](server/test/r7-reschedule-cancel.test.js): `R7 admin reschedule runs R1 at new time, rejects clash with reason and preserves old slot, and updates blocks on free slot`, `R7 cancelling a confirmed booking frees its staff and room and removes unsent reminders`, `R7 refuses rescheduling or cancelling already cancelled or completed bookings with 409` |
| R8 A real payment gateway | Uyên | [`server/src/services/vnpay.js`](server/src/services/vnpay.js) (`buildPaymentUrl`, `verifyReturn`); [`server/src/routes/payments.js`](server/src/routes/payments.js) (`POST /api/payments/vnpay/return`, `applyReturn`); one paid payment per booking and type through the unique index `payments_one_paid_per_kind` in [`server/db/schema.sql`](server/db/schema.sql) | [`server/test/r8-vnpay-return.test.js`](server/test/r8-vnpay-return.test.js): `R8 tampered amount is refused`, `R8 missing signature is refused`, `R8 same result twice is applied once`; [`server/test/vnpay.test.js`](server/test/vnpay.test.js) for the signature functions; [`server/test/r4-remaining.test.js`](server/test/r4-remaining.test.js) for the remainder |
| R9 Reminder e-mails | Uyên | [`server/scripts/reminders.js`](server/scripts/reminders.js) (`npm run reminders`); [`server/src/services/reminder.js`](server/src/services/reminder.js) (`dispatchDueReminders`); [`server/src/services/mail.js`](server/src/services/mail.js); [`server/src/routes/reminders.js`](server/src/routes/reminders.js) (`GET /api/reminders`) | [`server/test/r9-reminders.test.js`](server/test/r9-reminders.test.js): `R9 running reminders twice sends once`, `R9 cancelled booking gets none`, `R9 GET /api/reminders shows the customer the same reminder`; [`server/test/mail.test.js`](server/test/mail.test.js) for the message text |
| S1 A query built from strings | Kiên | [`server/src/db/users.js`](server/src/db/users.js), [`server/src/db/catalog.js`](server/src/db/catalog.js), [`server/src/db/schedule.js`](server/src/db/schedule.js), [`server/src/routes/conversations.js`](server/src/routes/conversations.js) | [`s1-login.test.js`](server/test/s1-login.test.js), [`s1-catalog.test.js`](server/test/s1-catalog.test.js), [`s1-schedule.test.js`](server/test/s1-schedule.test.js), [`s1-conversation-filter.test.js`](server/test/s1-conversation-filter.test.js) |
| S2 A secret in the code | Kiên | [`server/src/config/env.js`](server/src/config/env.js) requires `JWT_SECRET` before startup | [`s2-env.test.js`](server/test/s2-env.test.js), [`s2-startup.test.js`](server/test/s2-startup.test.js) |
| S3 `cors()` open to every origin | Kiên | [`server/src/app.js`](server/src/app.js), same-origin proxy in [`client/vite.config.js`](client/vite.config.js) | [`s3-origin.test.js`](server/test/s3-origin.test.js) |
| S4 No ownership check | Diệp | [`server/src/routes/bookings.js`](server/src/routes/bookings.js), [`server/src/routes/conversations.js`](server/src/routes/conversations.js), [`server/src/routes/gallery.js`](server/src/routes/gallery.js), [`server/src/routes/jobs.js`](server/src/routes/jobs.js), [`server/src/routes/payments.js`](server/src/routes/payments.js), [`server/src/routes/uploads.js`](server/src/routes/uploads.js), [`server/src/routes/admin.js`](server/src/routes/admin.js) | [`server/test/s4-ownership.test.js`](server/test/s4-ownership.test.js), [`server/test/s4-gallery-ownership.test.js`](server/test/s4-gallery-ownership.test.js) |
| S5 An upload with no limits | Uyên | [`server/src/routes/uploads.js`](server/src/routes/uploads.js) (`detectImage`, size limit, generated name, download headers); upload folder checked in [`server/src/config/env.js`](server/src/config/env.js) | [`server/test/s5-upload.test.js`](server/test/s5-upload.test.js): `S5 a file one byte over 5 MB is refused and the exact limit is accepted`, `S5 an HTML file named photo.jpg and declared image/jpeg is refused`, `S5 a real JPEG named ../../index.js is stored under a generated name inside UPLOAD_DIR`; [`server/test/s5-upload-review.test.js`](server/test/s5-upload-review.test.js) for the review follow-ups |

Section 5.2 also covers Kiên’s sign-in and JWT checks (criterion 5).

### 5.1 R1 to R3, R5 to R7 and S4 (Diệp)

Use a disposable PostgreSQL 17 database with the PA4 seed and `APP_NOW=2026-10-23T14:00`. Run the existing tests from `server/` with Node 22:

~~~sh
node --test --test-concurrency=1 test/r1-clash.test.js test/r1-schedule-clash.test.js test/r2-booking.test.js test/r3-pricing.test.js test/r5-gallery-select.test.js test/r5-r6-review.test.js test/r6-booking-state.test.js test/r7-reschedule-cancel.test.js test/s4-ownership.test.js test/s4-gallery-ownership.test.js
~~~

The seed has no booking. Checks that need `GS-1024` in `Chờ cọc 30%` first run the three requests in **Setup** under section 5.3 (`propose-time` on `c-linh-06`, `respond-proposal` accept `prop-01`, `POST /api/bookings`). Steps that require a signed VNPay success (confirmed booking `Đã đặt lịch`, staff job `job-101`, uploaded preview, or paid 70% remainder) are proven by the automated tests named in each block.

#### R1 Clash check by person and room

Enforced in: `checkClash`, `loadBusyBlocks` and `evaluateSlot` in `server/src/services/clash.js`; `GET /api/schedule` and `POST /api/schedule/clash-check` in `server/src/routes/schedule.js`. Only bookings in `Đã đặt lịch` block people and rooms; `Chờ cọc 30%` does not.

Tests: `R1 clash at 09:00 names Mai and 08:00-12:00`, `R1 free slot 13:00-14:00 is accepted`, `R1 cho_coc does not block`, `R1 clash-check detects Mai 08:00-12:00 seeded busy block and suggests open slots`, `R1 clash-check excludes ignoreBookingId and rejects unknown ignoreBookingId`.

Requests:

1. Clash at 09:00 on 2026-10-24 (fresh seed has Mai busy 08:00–12:00):

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","time":"09:00","packageId":"pkg-tn-premium","makeupArtistId":"u-mai","photographerId":"u-tuan","roomId":"room-b"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"clash":true,"explanation":"09:00 bị trùng vì Mai bận 08:00–12:00, mà gói Premium cần trang điểm 08:00–09:00.","conflicts":[{"resourceId":"u-mai","resourceName":"Mai","start":"08:00","end":"12:00","reason":"Trang điểm nhóm 4 người","bookingId":null}],"suggestions":[{"time":"13:00","text":"…"},{"time":"14:00","text":"14:00: trang điểm 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}]}
```

2. Free slot (make-up 13:00–14:00 with Mai, shoot 14:00–16:00 with Tuấn in Phòng B):

```http
POST /api/schedule/clash-check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","time":"14:00","packageId":"pkg-tn-premium","makeupArtistId":"u-mai","photographerId":"u-tuan","roomId":"room-b"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"clash":false,"explanation":"…","conflicts":[],"suggestions":[],"slot":{"makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"}}}
```

#### R2 Booking only after the customer agrees

Enforced in: `POST /api/bookings` in `server/src/routes/bookings.js`; `proposeTime` and `respondProposal` in `server/src/routes/conversations.js`.

Tests: `R2 POST /api/bookings enforces auth, admin role, 400 validation, 404, and 409 conflicts`, `R2 POST /api/bookings creates GS-1024 from agreed proposal, links conversation, and blocks duplicate booking with 409`, `R2 concurrent POST /api/bookings and POST /api/conversations/:id/propose-time never leave a booked thread with a pending proposal`.

Requests:

1. On a fresh seed, `c-linh-06` has no agreed proposal, so creating a booking is refused with `409`:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId":"c-linh-06"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error":{"code":"CONFLICT","message":"The customer has not accepted the proposed time yet"}}
```

2. Run **Setup** (section 5.3) to propose and accept `prop-01` on `c-linh-06`, then send the same `POST /api/bookings` request again:

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","price":{"total":1800000,"deposit":540000,"remaining":1260000}}}
```

Sending it a second time for `c-linh-06` returns `409 Conflict`.

#### R3 The server decides the money

Enforced in: `calculateBookingPrice` in `server/src/routes/bookings.js`. Prices are integer VND read from the package (`pkg-tn-premium`: 1.800.000đ -> 30% deposit 540.000đ, 70% remaining 1.260.000đ). Extras do not change fixed package price. Client-supplied money fields (`price`, `total`, `deposit`, `remaining`, `amount`) are rejected/ignored and never stored.

Tests: `R3 fixed-price package (pkg-tn-premium) computes integer VND { total: 1800000, deposit: 540000, remaining: 1260000 }`, `R3 extras do not change fixed package price`, `R3 per-person package (pkg-ky-yeu) computes total = price * participantCount, 30% deposit, and 70% remaining as integer VND`, `R3 rejects or ignores client-supplied money/price fields on POST /api/bookings and never persists them`, `R3 validates per-person computed total against PostgreSQL integer range at the upper boundary`.

Requests:

After proposing and accepting `prop-01` on `c-linh-06` (steps 1–2 of **Setup** in section 5.3), send a tampered price in `POST /api/bookings`:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId":"c-linh-06","price":{"total":1000,"deposit":300,"remaining":700}}
```

Expected: because `createBookingSchema` uses `.strict()`, the server returns `400 Bad Request` (`BAD_REQUEST` with `fields`) and persists nothing. Sending only `{"conversationId":"c-linh-06"}` creates `GS-1024` with `{"total":1800000,"deposit":540000,"remaining":1260000}` computed from `pkg-tn-premium`.

#### R5 Photo choice

Enforced in: `POST /api/gallery/:id/select`, `requireBookingCustomer` and `validateSelectPayload` in `server/src/routes/gallery.js`. Only the booking's customer may choose photos, only from previews belonging to that booking, and never more than `maxSelect` (30 for `pkg-tn-premium`, 10 for `pkg-chan-dung`).

Tests: `R5 only booking owner selects photos; unauthenticated gets 401 and non-owners get 403`, `R5 accepts only previews belonging to the same booking and rejects foreign or unknown preview IDs`, `R5 enforces maximum 30 photos on Premium package and package maxSelect 10 on Portrait package`, `R5 validates payload fields, duplicates, unknown keys, missing or NUL booking IDs, and allows replacing selection`, `R5 & R6 reject empty photo_selections row without selected_photos and serialize concurrent mutations cleanly`.

Requests (after **Setup**, a signed deposit confirming `GS-1024`, and preview upload `prev-01` to `GS-1024` as done in `server/test/r5-gallery-select.test.js`):

```http
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"photoIds":["prev-01"],"notes":"Chỉnh sáng da tự nhiên"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"success":true,"bookingId":"GS-1024","selectedCount":1,"selectedPhotos":["prev-01"],"status":"Đã chọn ảnh","submittedAt":"…"}
```

Sending a foreign/unknown preview ID or more than `maxSelect` IDs returns `400`/`409` in the error shape and changes nothing.

#### R6 Steps in order

Enforced in: `BOOKING_TRANSITIONS`, `loadBookingTransitionState` and `assertBookingTransition` in `server/src/services/booking-state.js`, called by `server/src/routes/bookings.js`, `server/src/routes/gallery.js` and `server/src/routes/payments.js`.

Tests: `R6 jump Cho coc 30% to Hoan thanh is refused with 409 and PATCH status override is refused, while valid full path completes with 200`, `R6 receive without final link is refused with 409 and succeeds with 200 once final link is attached`, `R6 receive without 70% payment is refused with 409 even when final link is attached, then succeeds after 70% payment`, `R6 receive enforces auth, ownership, strict empty body, 404, cancelled or completed guards, and concurrency`, `R6 selection, final-link, reschedule, and cancel obey the single state table (409 on illegal jumps, 200 on valid steps)`, `R6 single transition table in services/booking-state.js enforces 70% payment gate and all lifecycle transitions`.

Requests (after **Setup**, while `GS-1024` is still `Chờ cọc 30%`):

1. Jump straight to `Hoàn thành` via `PATCH /api/bookings/GS-1024` — refused:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"status":"Hoàn thành"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":{"code":"BAD_REQUEST","message":"…","fields":{"status":"…"}}}
```

2. Call `POST /api/gallery/GS-1024/receive` before deposit, photo choice, 70% payment and final link — refused with `409 Conflict`:

```http
POST /api/gallery/GS-1024/receive
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error":{"code":"CONFLICT","message":"…"}}
```

3. After the signed deposit, completed shoot job, photo selection, 70% payment and `POST /api/bookings/GS-1024/final-link`, `POST /api/gallery/GS-1024/receive` returns `200 OK` and moves `GS-1024` to `Hoàn thành`.

#### R7 Changes and cancellations

Enforced in: `PATCH /api/bookings/:id`, `lockScheduleResources` and `updatePaidRescheduleArtifacts` in `server/src/routes/bookings.js`; `checkClash` with `ignoreBookingId` in `server/src/services/clash.js`; `reschedule` and `cancel` transitions in `server/src/services/booking-state.js`.

Tests: `R7 admin reschedule runs R1 at new time, rejects clash with reason and preserves old slot, and updates blocks on free slot`, `R7 cancelling a confirmed booking frees its staff and room and removes unsent reminders`, `R7 refuses rescheduling or cancelling already cancelled or completed bookings with 409`, `R7 handles pkg-ky-yeu without makeup or room, paid_unapplied cancel guard, sent reminder preservation, and concurrent cancel vs reschedule`.

Requests (after **Setup**, creating `GS-1024` in `Chờ cọc 30%`):

1. Reschedule into Mai's busy block at 09:00 on 2026-10-24 — refused with R1 reason, original slot preserved:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","time":"09:00"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error":{"code":"CONFLICT","message":"09:00 bị trùng vì Mai bận 08:00–12:00, mà gói Premium cần trang điểm 08:00–09:00."}}
```

2. Reschedule to a free slot (2026-11-01 10:00) — accepted:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-11-01","time":"10:00"}
```

Expected: `200 OK` with `booking.date` = `"2026-11-01"`, `booking.shoot.start` = `"10:00"`.

3. Cancel the booking — frees staff and room and removes unsent reminders (for confirmed bookings):

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"status":"Đã hủy","cancelReason":"Khách báo bận việc gia đình, xin huỷ lịch chụp."}
```

Expected: `200 OK` with `booking.status` = `"Đã hủy"`. Calling `PATCH /api/bookings/GS-1024` again to reschedule or cancel returns `409 Conflict`.

#### S4 No ownership check

Enforced in: role and owner checks in `server/src/routes/bookings.js`, `server/src/routes/conversations.js`, `server/src/routes/gallery.js`, `server/src/routes/jobs.js`, `server/src/routes/payments.js`, `server/src/routes/uploads.js`, and `server/src/routes/admin.js`. Lists (`GET /api/bookings`, `GET /api/conversations`, `GET /api/staff/jobs`) scope rows inside the SQL query to what the caller may see.

Tests: `S4 missing or invalid token gets 401 across booking, conversation, schedule, and staff job endpoints`, `S4 GET /api/bookings, GET /api/conversations, and GET /api/staff/jobs return only records the caller may view`, `S4 customer2 and unassigned staff3 cannot read GS-1024 or Linh conversation`, `S4 linh and non-admins cannot create, reschedule, cancel a booking, attach final link, or run admin schedule endpoints`, `S4 staff3 and non-assigned users cannot update GS-1024 jobs while assigned staff can`, `S4 admin thao and non-superadmins cannot access superadmin account or settings endpoints`, `S4 POST /api/gallery/:id/select enforces 401 on missing or invalid token, 403 pre-read ownership on customer2 and studio roles, and 200 for owner`, `S4 POST /api/gallery/:id/receive enforces 401 on missing or invalid token, 403 pre-read ownership on customer2 and studio roles, and 200 for owner`, `S4 POST /api/staff/jobs/:id/previews enforces 401 and assigned-staff 403 ownership with 201 positive control`, `S4 GET /api/previews/:id enforces 401 and owner, assigned-staff, or admin 403 boundary with 200 positive controls`.

Requests (after **Setup** creates `GS-1024`; requests targeting `job-101` / `prev-01` require the signed deposit and upload performed by the test suite):

```http
# customer2 cannot read GS-1024 -> 403
GET /api/bookings/GS-1024
Authorization: Bearer {{token:customer2}}

# customer2 cannot pay GS-1024 deposit -> 403
POST /api/payments/deposit
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"bookingId":"GS-1024","paymentMethod":"vnpay"}

# customer2 cannot choose GS-1024 photos -> 403
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"photoIds":["prev-01"]}

# customer2 cannot read Linh's conversation -> 403
GET /api/conversations/c-linh-06
Authorization: Bearer {{token:customer2}}

# staff3 cannot update GS-1024's job -> 403
PATCH /api/staff/jobs/job-101
Authorization: Bearer {{token:staff3}}
Content-Type: application/json

{"status":"Hoàn thành"}

# staff3 cannot add previews to GS-1024's job -> 403
curl -i http://localhost:3001/api/staff/jobs/job-101/previews \
  -H "Authorization: Bearer $STAFF3" \
  -F "file=@real.jpg;type=image/jpeg"

# linh cannot create a booking -> 403
POST /api/bookings
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"conversationId":"c-linh-06"}

# linh cannot change or cancel a booking -> 403
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"status":"Đã hủy","cancelReason":"Unauthorized cancel"}

# linh cannot add a final link -> 403
POST /api/bookings/GS-1024/final-link
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"finalLink":"https://example.com/photos"}

# thao (admin) cannot create an Admin account -> 403
POST /api/admin/accounts
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"name":"Extra","email":"extra@dukstudio.vn","password":"Password123!"}

# thao (admin) cannot change settings -> 403
PUT /api/admin/settings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"openingHours":"08:00 - 19:00","reminderHoursBefore":12}

# No token cannot open a preview file -> 401
GET /api/previews/prev-01

# customer2 cannot open a preview file of GS-1024 -> 403
GET /api/previews/prev-01
Authorization: Bearer {{token:customer2}}
```

Each forbidden request returns `403` (or `401` without a token) in the error shape and leaves the database unchanged.

### 5.2 S1 to S3 and JWT (Kiên)

Use a disposable PostgreSQL 17 database with the PA4 seed. Run the existing tests from `server/` with Node 22:

~~~sh
node --test --test-concurrency=1 test/jwt.test.js test/s1-login.test.js test/s1-catalog.test.js test/s1-schedule.test.js test/s1-conversation-filter.test.js test/s2-env.test.js test/s2-startup.test.js test/s3-origin.test.js
~~~

#### S1 Parameterized queries and validated filters

Enforced in: `findUserForSignIn` in `server/src/db/users.js`, `readCatalog` in `server/src/db/catalog.js`, `readDailySchedule` in `server/src/db/schedule.js`, and `listConversations` in `server/src/routes/conversations.js`. The routes validate filter values before passing them to parameterized queries.

Tests: `S1 sign-in rejects a quoted SQL condition in either credential`, `S1 sign-in rejects a SQL statement separator in either credential`, `S1 catalog rejects SQL-shaped service filters and leaves valid responses intact`, `S1 daily schedule rejects ambiguous, invalid and SQL-shaped dates`, and `S1 conversation status rejects SQL-shaped input and preserves customer scope`.

The sign-in test sends `POST /api/auth/login` with each checked-in fixture in the `email` field and then in the `password` field. Each request returns `401` with `{"error":{"code":"UNAUTHORIZED","message":"Invalid email or password"}}`. The seven accounts remain unchanged and a valid Linh sign-in returns `200`.

The catalog test sends `GET /api/catalog?service=<encoded test fixture>` using the fixture in `server/test/s1-catalog.test.js`. It returns `400` with `BAD_REQUEST` and `fields.service`. A valid filter still returns `200` with the same data as before.

#### S2 Required JWT secret and history check

Enforced in: `server/src/config/env.js` checks for a nonblank `JWT_SECRET` before Express listens.

Tests: `S2 loads configuration when JWT_SECRET is set`, `S2 refuses to load configuration without JWT_SECRET`, `S2 server entry point stops when JWT_SECRET is absent`, and `S2 server entry point stops when JWT_SECRET is blank`.

From the repository root, search reachable history in PowerShell. These commands report paths and commit IDs without printing matched values. Review matches locally before treating them as findings.

~~~powershell
git log --all --name-only --format= | Sort-Object -Unique | Select-String '(^|/)(\.env(\..*)?|marking\.env)$'
git log --all --format='%h' --name-only -G '(JWT_SECRET|VNP_HASH_SECRET|DATABASE_URL|SMTP_PASS)[[:space:]]*[:=]'
~~~

From `server/`, in a clean PowerShell session with `DATABASE_URL` set for the disposable database, run:

~~~powershell
Remove-Item Env:JWT_SECRET -ErrorAction SilentlyContinue
node src/server.js
$LASTEXITCODE
~~~

Expected result: exit code `1` and `JWT_SECRET is required` on stderr. Use the commands without loading an environment file.

#### S3 Same-origin API access

Enforced in: `createApp` in `server/src/app.js` grants no cross-origin permission. `client/vite.config.js` proxies the browser’s relative `/api` requests on the same origin.

Tests: `S3 a cross-origin profile request gets no wildcard or reflected origin` and `S3 an untrusted preflight reaches the profile route without CORS permission`.

~~~http
GET /api/auth/me
Authorization: Bearer {{token:linh}}
Origin: http://attacker.example
~~~

Answer: `200 OK` for the valid token, with no `Access-Control-Allow-Origin` or `Access-Control-Allow-Credentials` header. A matching `OPTIONS` preflight grants no CORS permission. Repeat without `Origin` and check that the profile returns `200`. Sign in through Vite preview to verify the same-origin browser path.

#### JWT Sign-in and role authorization

Enforced in: `signIn` in `server/src/routes/auth.js` verifies the credentials and issues an eight-hour HS256 token. `requireAuth` in `server/src/middleware/auth.js` verifies the Bearer token using HS256. `requireRole` checks the verified role.

Tests: `JWT no token gets 401`, `JWT alg none is refused`, `JWT token signed with another secret`, `JWT expired token`, `JWT edited payload`, `JWT wrong password and unknown email answer the same`, and `JWT role comes from the token`.

~~~http
POST /api/auth/login
Content-Type: application/json

{"email":"linh","password":"{{demo-password:linh}}"}
~~~

Answer: `200 OK` with `token` and `user` for the seeded customer. Use the issued token in `Authorization: Bearer {{token:linh}}` on `GET /api/auth/me` and expect `200`. Repeat without the header and expect `401`. Call `GET /api/admin/settings` with Linh’s token for `403`, then with the Superadmin token for `200`.

### 5.3 R4, R8, R9 and S5 (Uyên)

The checks below assume the seed of the brief and `APP_NOW=2026-10-23T14:00`. The seed has no booking, so each block that needs `GS-1024` starts with the same four requests, shown once here as "Setup". A signed VNPay result can only be produced by the gateway or with the sandbox hash secret, so R4 and R8 show the refusals directly and name the test that signs a result.

#### Setup (creates GS-1024 in `Chờ cọc 30%`)

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","text":"Studio đề xuất makeup 13:00–14:00 và chụp 14:00–16:00 ngày 24/10 tại Phòng B."}
```

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision":"accept","proposalId":"prop-01"}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId":"c-linh-06"}
```

Answer: `201 Created`, booking `GS-1024`, `price` = `{"total":1800000,"deposit":540000,"remaining":1260000}`, status `Chờ cọc 30%`.

#### R4 The deposit holds the slot, and only then

Enforced in: `server/src/routes/payments.js` (`createCheckout` prices the checkout from the booking; `resolveDeposit` re-checks the people and the room; `confirmSlot` assigns staff and creates the reminder).
Tests: `R4 deposit success holds the slot`, `R4 slot taken in the meantime stays cho_coc and says why`, `R4 failed payment changes nothing`.

1. After Setup, Linh starts the deposit. The server takes the amount from the booking, not from the request:

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "vnpay"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "percentage": 30, "status": "pending", "expiresAt": "…", "redirectUrl": "…"}}
```

2. The booking is still `Chờ cọc 30%`: the slot is not held until the signed result is applied. The tests then deliver the signed result and check the three outcomes:
   - slot still free: `POST /api/payments/vnpay/return` answers `200`, the booking becomes `Đã đặt lịch`, two staff jobs and one reminder are created;
   - slot taken meanwhile: `200` with `slot_conflict: true`, the payment is `paid_unapplied`, the booking stays `Chờ cọc 30%`, and `explanation` names the busy person or room and `suggestions` lists free times;
   - failed or cancelled payment: the transaction becomes `failed`, and booking, jobs and reminders do not change.
3. A second deposit while the first is active is refused:

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "A deposit payment is already pending until …. Continue the existing payment."}}
```

#### R8 A real payment gateway (VNPay sandbox)

Enforced in: `server/src/services/vnpay.js` (`verifyReturn` checks the HMAC-SHA512 signature with `crypto.timingSafeEqual`), `server/src/routes/payments.js` (`POST /api/payments/vnpay/return` verifies the signature, then the amount and `vnp_TxnRef` against the stored transaction, inside one database transaction), and the unique index `payments_one_paid_per_kind` in `server/db/schema.sql`.
Tests: `R8 tampered amount is refused`, `R8 missing signature is refused`, `R8 same result twice is applied once`.

Forged or tampered results (needs the Setup and the deposit request above; the values are examples):

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef":"…","vnp_Amount":"100000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_SecureHash":"0000"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid VNPay signature", "fields": {"vnp_SecureHash": "Signature verification failed"}}}
```

A result without `vnp_SecureHash` answers `400` with `fields.vnp_SecureHash`. A result that is validly signed but carries another amount is refused with `fields.vnp_Amount`. In both cases status, jobs and reminders do not change. The same signed result sent twice answers `200` both times (`already_applied: false`, then `true`) and the booking, the two jobs and the reminder are written once. The test file signs the results with a test hash secret.

#### R9 Reminder e-mails

Enforced in: `server/scripts/reminders.js` (command), `server/src/services/reminder.js` (`dispatchDueReminders` locks a due reminder with `FOR UPDATE SKIP LOCKED` and writes `sent_at` only after the mail was accepted; only bookings in `Đã đặt lịch` are reminded), `server/src/services/mail.js` (message with booking code, time and place), `server/src/routes/reminders.js`.
Tests: `R9 running reminders twice sends once`, `R9 cancelled booking gets none`, `R9 GET /api/reminders shows the customer the same reminder`.

```sh
cd server && npm run reminders
```

Output when one reminder is due: `Reminder for GS-1024 sent.` then `Reminders sent: 1. Failed: 0.`. Running the same command again prints `Reminders sent: 0. Failed: 0.` and Mailpit receives no second mail. The customer sees the same reminder:

```http
GET /api/reminders
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"reminders":[{"id":"rem-1024-1","bookingId":"GS-1024","customerId":"u-linh","title":"Nhắc lịch chụp ngày 24/10","sendAt":"2026-10-23T12:00:00Z","channels":["E-mail","Trong ứng dụng"],"emailStatus":"Đã gửi"}]}
```

The reminder is due 24 hours before the earliest milestone (make-up at 13:00 on 24/10), so with `APP_NOW=2026-10-23T14:00` it is already due. `emailStatus` is `Chờ gửi` before the command runs and `Đã gửi` after it. A cancelled booking is excluded by the query, so it neither receives mail nor appears in the list.

#### S5 An upload with no limits

Enforced in: `server/src/routes/uploads.js` (5 MiB limit, `detectImage` reads the first bytes for JPEG, PNG and WebP, the stored name is `crypto.randomUUID()` plus an extension taken from the detected type, downloads send an image `Content-Type` and `X-Content-Type-Options: nosniff`); `server/src/config/env.js` refuses an `UPLOAD_DIR` inside `server/src/`.
Tests: `S5 a file one byte over 5 MB is refused and the exact limit is accepted`, `S5 an HTML file named photo.jpg and declared image/jpeg is refused`, `S5 a real JPEG named ../../index.js is stored under a generated name inside UPLOAD_DIR`.

The seed has no job; the job `job-GS-1024-photographer` of `tuan` exists after the signed deposit of Setup is applied (the test file creates its own job `job-101` directly). Each curl line below sends one file as `tuan`:

```sh
# 1. One byte over the limit: 400 with fields.file, nothing stored
head -c 5242881 /dev/zero > over.bin
curl -i http://localhost:3001/api/staff/jobs/job-GS-1024-photographer/previews \
  -H "Authorization: Bearer $TUAN" \
  -F "file=@over.bin;type=image/png"

# 2. HTML named photo.jpg, declared image/jpeg: 400, nothing stored
printf '<html><script>alert(1)</script></html>' > photo.jpg
curl -i http://localhost:3001/api/staff/jobs/job-GS-1024-photographer/previews \
  -H "Authorization: Bearer $TUAN" \
  -F "file=@photo.jpg;type=image/jpeg"

# 3. A real JPEG named ../../index.js: 201, stored under a generated name
curl -i http://localhost:3001/api/staff/jobs/job-GS-1024-photographer/previews \
  -H "Authorization: Bearer $TUAN" \
  -F "file=@real.jpg;filename=../../index.js;type=text/javascript"
```

Answers: the first two return `400` in the error shape (`{"error":{"code":"BAD_REQUEST","message":"…","fields":{"file":"…"}}}`); `UPLOAD_DIR` stays empty. The third returns `201` with `preview.filename` like `1b4e28ba-2fa1-4d3b-a3f0-5c9d6e7f8a10.jpg`, and no `index.js` appears outside `UPLOAD_DIR`. `GET /api/previews/:id` returns `image/jpeg` with `X-Content-Type-Options: nosniff`.

### 5.4 Verification record of 2026-12-21

These runs were made on `main` at `64e1412` on Docker Desktop for Windows, in a `node:22-slim` container started with `--cpus=1 --memory=1g --pids-limit=256`, next to a `postgres:17` container with an empty database, on a Docker network created with `--internal` (no route out). `npm ci --ignore-scripts` ran first, while the network was available, as in the marking steps. The gateway variables `VNP_*` came from `marking.env`; no other value of that file was used. The server ran with a random `JWT_SECRET` and the other variables from `.env.example`.

| Check | Command or requests | Result |
| --- | --- | --- |
| Seed twice | `npm run seed`, then `npm run seed` again | Both printed `GradStudio seed complete.` |
| Start | `npm start`, then `GET /api/auth/me` without a token | Answered `401` one second after launch |
| Tests | `npm test` | 207 tests, 22 suites, 207 pass, 0 fail, 0 skipped, 0 todo, 162 s (limit 300 s) |
| Contract | `node tools/contract-check.mjs --base http://127.0.0.1:3001 --only <file>.md`, with the database emptied, `npm run seed` and `npm start` before each file | 121/121 examples, 0 FAIL: `01-auth` 6/6, `02-catalog` 3/3, `03-chat` 41/41, `04-schedule` 9/9, `05-bookings` 17/17, `06-payments` 17/17, `07-reminders` 3/3, `08-jobs` 5/5, `09-gallery` 11/11, `10-admin` 9/9. The tool reads the demo accounts from `BACKEND.md` and `FRONTEND.md`, so both must be present in the repository root |
| R3, R4, R8, R9 | The Setup of section 5.3, `POST /api/payments/deposit`, then `POST /api/payments/vnpay/return` with results signed by us with the sandbox hash secret | Checkout amount `540000` and host `sandbox.vnpaytest.vn`. A wrong hash, a missing hash, another amount (even signed) and another secret each got `400`, and the booking stayed `Chờ cọc 30%`. A signed cancelled result changed nothing. One signed result sent twice answered `200` and `200` (`already_applied` `false`, then `true`); the booking became `Đã đặt lịch`, `tuan` and `mai` each got one job, and one reminder (`Chờ gửi`) was listed |
| S1 | `' OR '1'='1`, `'; DROP TABLE users; --` and `{"$ne":null}` in both sign-in fields, as sign-in objects, in `catalog?service`, `schedule?date`, `conversations?status` and in the booking, conversation and preview ids | `401`, `400` or `404` every time; never `200` or `500`; sign-in still worked afterwards |
| S2 | The two history searches of section 5.2, then `node src/server.js` without `JWT_SECRET` | The history lists only `server/.env.example` and test files with placeholder values (`test-only-hash-secret`, `test-only-config-value`). The values of `marking.env` appear in no commit (`git log --all -S<value>` found none). The server exited `1` with `JWT_SECRET is required. Set it before starting the server.` |
| S3 | `GET /api/auth/me` with `Origin: http://attacker.example` | `200` with no `Access-Control-Allow-Origin` |
| S4 | The 13 requests of the rubric, as `customer2`, `staff3`, `linh`, `thao` and without a token | `403` (`401` without a token) each time; the booking list of `customer2` and the job list of `staff3` do not contain `GS-1024` |
| S5 | One byte over 5 MiB, an HTML file named `photo.jpg` declared `image/jpeg`, a real JPEG named `../../index.js` | The first two got `400` with `fields.file`; the third got `201` with a generated UUID name, and `GET /api/previews/:id` answered `image/jpeg` with `X-Content-Type-Options: nosniff` |

What these runs do not show: the results in the R8 row were signed by us, so they check the server, not the gateway's own page; the browser payment through the sandbox page was checked earlier and not repeated. `npm run reminders` was not run against a mail catcher on this date. The timing is that of our machine, not of the marking machine.

## 6. Uploads

- **Endpoint:** `POST /api/staff/jobs/:id/previews`, multipart field `file`, one file per request.
- **Accepted:** JPEG, PNG and WebP. The server reads the first bytes of the file; the file name and the declared `Content-Type` are ignored.
- **Size limit:** 5 MiB (5242880 bytes). One byte more is refused with `400` and `fields.file`; a file of exactly that size is accepted.
- **Refused files:** nothing stays stored, neither on disk nor in `previews`.
- **Where files go:** the folder named by `UPLOAD_DIR` (default `./uploads`, excluded from git and from the zip). The server refuses to start when that folder is inside `server/src/`. Each file is stored as `crypto.randomUUID()` plus an extension taken from the detected type.
- **Who may upload:** only the staff member assigned to the booking's job.
- **Who may open a file:** `GET /api/previews/:id` needs a token and is open to the booking's customer, the assigned staff member and Admin. The answer has an image `Content-Type` taken from the file's bytes and `X-Content-Type-Options: nosniff`, so a stored file is never served as HTML.

## 7. Sign-in

The SPA stores the issued token and user in `localStorage` under `dukstudio_auth_session` so the session survives refreshes and the full-page VNPay redirect. On startup, `AuthContext` checks the saved token through `GET /api/auth/me`. The API client sends the token in the Bearer header. Logout or a 401 for the current session clears the local copy. Express verifies the token and role on protected requests.

## 8. Payments and reminders

**Gateway:** VNPay, sandbox (test) mode only. The server never calls a gateway outside its sandbox. Host of the payment page: `sandbox.vnpaytest.vn` (`VNP_URL` points to its `paymentv2/vpcpay.html` page).

**Test payment:** on the VNPay sandbox page choose the domestic bank method with the bank NCB and use VNPay's published sandbox test card. It is public test data, not a secret, and the marking machine may not reach VNPay's documentation, so it is copied here from that documentation (`sandbox.vnpayment.vn/apis`):

| Field | Value |
| --- | --- |
| Bank | NCB |
| Card number | `9704198526191432198` |
| Card holder | `NGUYEN VAN A` |
| Issue date | `07/15` |
| OTP | `123456` |

The credentials of our sandbox merchant (`VNP_TMN_CODE`, `VNP_HASH_SECRET`) are only in `marking.env`, which is attached beside the zip and never committed.

**How a payment is confirmed:** by the signature on the result that returns through the browser. The page `/thanh-toan/ket-qua` posts the `vnp_*` parameters to `POST /api/payments/vnpay/return`. The server checks the HMAC-SHA512 signature, then the amount and `vnp_TxnRef` against the stored transaction, and only then changes the booking. No IPN or webhook is used, because the marking machine cannot be reached from the internet. The amount sent to the gateway comes from the booking (R3).

**How reminders go out:** by a command, `npm run reminders` in `server/`. It sends every reminder that is due at `APP_NOW` through the SMTP settings (a mail catcher when marking) and sets `sent_at`. There is no scheduler, so the command must be run again for later reminders. Running it again sends nothing new.

### Sandbox checkout

For both the 30% deposit and the 70% balance, the three payment choices (`bank_transfer`, `vnpay`, and `momo`) open the same VNPay sandbox checkout in PA4.

## 9. Product owner decisions

The detailed rules are in [`docs/api/README.md`](docs/api/README.md): the four team defaults under `## Changes` (2026-12-09) and the class-wide payment rulings in section 6.

| Post | What it decided |
| --- | --- |
| [Product owner reply in the course group](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28996119823420147&reply_comment_id=28996873053344824) | A failed or cancelled deposit leaves the booking in `Chờ cọc 30%` and allows a retry. A deposit paid for a slot taken in the meantime stays unapplied: the studio contacts the customer and there is no second deposit. The checkout expiry matches the gateway deadline, with one unexpired checkout per booking and payment type. |
| Class-wide payment clarification of 2026-12-08, recorded in [`docs/api/README.md`](docs/api/README.md) section 6 | One active checkout and one applied payment per booking and type. A payment after expiry is recorded as `received_late`, shown to Admin only and not applied. |

## 10. Not done

All 31 endpoints of `docs/api/README.md` exist and R1-R9 and S1-S5 have tests. These gaps remain:

- **Marking machine.** The run in section 5.4 (1 CPU / 1 GB, no network, 207/207 tests in 162 s) was made on our own Docker Desktop. The marking machine itself has not been tried, so its timing may differ.
- **Signed payment results.** A signed VNPay result can only come from the gateway or from the sandbox hash secret. The contract files show its refusals and name the tests that sign a result; the full success path was exercised through the real sandbox checkout in the browser.
- **Payment checks need `marking.env`.** Without the `VNP_*` variables from `marking.env`, R8 and `06-payments.md` cannot run.
- **Reminders are not scheduled.** They go out only when `npm run reminders` is run.
- **No "Gửi lỗi" reminder status.** A reminder whose e-mail fails keeps the status `Chờ gửi` and is sent again by the next `npm run reminders`; the failure is visible only in the command output. Showing it needs a new column in `server/db/schema.sql` and a change to `docs/api/07-reminders.md`.
- **`reconciliationPayments` is not returned.** `docs/api/05-bookings.md` describes it for the Admin booking detail, but the API leaves it out. The payments are stored (`captured_extra`, `reconciliation_pending`), so a deposit paid after its booking was cancelled is kept but the Admin does not see it on screen.
- **No second reminder for some moved bookings.** After a reminder was sent, moving the booking sends no second e-mail when the new `due_at` is at or before the previous `sent_at`; the status stays `Đã gửi`. A later `due_at` does send one: a reminder sent at 13:00, then a move at 15:00 to a time with `due_at` 14:00, is sent again. In both cases the chat message tells the customer about the new time.
- **Customer gallery and the 70% button.** The customer gallery cannot disable the 70% checkout button specifically for an unfinished photographer job. The customer booking response does not expose that status. Express checks the job on `POST /api/payments/remaining` and the gallery displays the reason when the server returns HTTP 409. For PA5, add a reviewed boolean `jobCompleted` to the customer booking contract so the gallery can explain the outstanding job and disable checkout before submission. Keep the server check authoritative.
