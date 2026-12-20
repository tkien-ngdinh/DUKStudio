# GradStudio backend

Product name: **GradStudio**. Team project name: **DUKStudio**.

> **Status of this file.** Tasks 32 and 33 of the PA#4 tracker fill it in.
> Task 33 (this change) fills section 5, "Rules and checks". Each member edits only their own rows and blocks.
> Task 32 completes the other sections, and Uyên merges everything.
> Markers: `TODO(Task 32)` means a section still to be written; `TODO(Kiên)` and `TODO(Diệp)` mean a row still to be filled by that owner.
> Remove every marker before submission.

## 1. Team

| Name | Student ID |
| --- | --- |
| Nguyễn Đình Trung Kiên | 24120195 |
| Nguyễn Thanh Hạ Uyên | 24120243 |
| Dương Thị Bích Diệp | 24120247 |

## 2. How to run it

TODO(Task 32): database and version (PostgreSQL 17), the commands in `server/` (`npm ci --ignore-scripts`, copy `.env.example` to `.env`, `npm run seed`, `npm start`, `npm test`, `npm run reminders`) and one line for each variable in `server/.env.example`.

## 3. Demo accounts

TODO(Task 32): the table of the seven demo accounts (`linh`, `customer2`, `thao`, `mai`, `tuan`, `staff3`, `superadmin`) with e-mail and password.

## 4. Data model

TODO(Task 32): tables, main fields and links, taken from `server/db/schema.sql`.

## 5. Rules and checks

How to read this section. The table gives the file that enforces each rule, the tests that prove it and the owner. The request blocks under the table show the check the way the contract examples do. A check that needs a state the seed does not have creates that state first through the API.

| ID | Owner | Enforced in | Tests (name starts with the ID) |
| --- | --- | --- | --- |
| R1 Clash check by person and room | Diệp | TODO(Diệp) | TODO(Diệp) |
| R2 Booking only after the customer agrees | Diệp | TODO(Diệp) | TODO(Diệp) |
| R3 The server decides the money | Diệp | TODO(Diệp) | TODO(Diệp) |
| R4 The deposit holds the slot, and only then | Uyên | [`server/src/routes/payments.js`](server/src/routes/payments.js) (`createCheckout`, `resolveDeposit`, `confirmSlot`); clash re-check in [`server/src/services/clash.js`](server/src/services/clash.js); reminder due time in [`server/src/services/reminder.js`](server/src/services/reminder.js) | [`server/test/r4-deposit.test.js`](server/test/r4-deposit.test.js): `R4 deposit success holds the slot`, `R4 slot taken in the meantime stays cho_coc and says why`, `R4 failed payment changes nothing`; [`server/test/r4-remaining.test.js`](server/test/r4-remaining.test.js) for the 70% payment |
| R5 Photo choice | Diệp | TODO(Diệp) | TODO(Diệp) |
| R6 Steps in order | Diệp | TODO(Diệp) | TODO(Diệp) |
| R7 Changes and cancellations | Diệp | TODO(Diệp) | TODO(Diệp) |
| R8 A real payment gateway | Uyên | [`server/src/services/vnpay.js`](server/src/services/vnpay.js) (`buildPaymentUrl`, `verifyReturn`); [`server/src/routes/payments.js`](server/src/routes/payments.js) (`POST /api/payments/vnpay/return`, `applyReturn`); one paid payment per booking and type through the unique index `payments_one_paid_per_kind` in [`server/db/schema.sql`](server/db/schema.sql) | [`server/test/r8-vnpay-return.test.js`](server/test/r8-vnpay-return.test.js): `R8 tampered amount is refused`, `R8 missing signature is refused`, `R8 same result twice is applied once`; [`server/test/vnpay.test.js`](server/test/vnpay.test.js) for the signature functions; [`server/test/r4-remaining.test.js`](server/test/r4-remaining.test.js) for the remainder |
| R9 Reminder e-mails | Uyên | [`server/scripts/reminders.js`](server/scripts/reminders.js) (`npm run reminders`); [`server/src/services/reminder.js`](server/src/services/reminder.js) (`dispatchDueReminders`); [`server/src/services/mail.js`](server/src/services/mail.js); [`server/src/routes/reminders.js`](server/src/routes/reminders.js) (`GET /api/reminders`) | [`server/test/r9-reminders.test.js`](server/test/r9-reminders.test.js): `R9 running reminders twice sends once`, `R9 cancelled booking gets none`, `R9 GET /api/reminders shows the customer the same reminder`; [`server/test/mail.test.js`](server/test/mail.test.js) for the message text |
| S1 A query built from strings | Kiên | TODO(Kiên) | TODO(Kiên) |
| S2 A secret in the code | Kiên | TODO(Kiên) | TODO(Kiên) |
| S3 `cors()` open to every origin | Kiên | TODO(Kiên) | TODO(Kiên) |
| S4 No ownership check | Diệp | TODO(Diệp) | TODO(Diệp) |
| S5 An upload with no limits | Uyên | [`server/src/routes/uploads.js`](server/src/routes/uploads.js) (`detectImage`, size limit, generated name, download headers); upload folder checked in [`server/src/config/env.js`](server/src/config/env.js) | [`server/test/s5-upload.test.js`](server/test/s5-upload.test.js): `S5 a file one byte over 5 MB is refused and the exact limit is accepted`, `S5 an HTML file named photo.jpg and declared image/jpeg is refused`, `S5 a real JPEG named ../../index.js is stored under a generated name inside UPLOAD_DIR`; [`server/test/s5-upload-review.test.js`](server/test/s5-upload-review.test.js) for the review follow-ups |

Kiên also owns the sign-in and JWT checks (criterion 5). Add them as a block under 5.x when the row is filled; the JWT tests are in `server/test/jwt.test.js`.

### 5.1 R1 to R3, R5 to R7 and S4 (Diệp)

TODO(Diệp): for each rule, one block in the form below. Use the example data of the brief (GS-1024, Mai, Tuấn, Phòng B, 24 Oct 2026). For S4 write one request per attacker/target pair from the rubric. Keep only the rows and blocks of your own.

~~~text
#### R? <short title>
Enforced in: <file and function>
Test: <exact test name>
Requests:
<http pair like the contract examples; create the state first when the seed lacks it>
~~~

### 5.2 S1 to S3 and JWT (Kiên)

TODO(Kiên): for each flaw, one block in the form below. For S2 write the two commands: the history search for secrets, and the server start without `JWT_SECRET`. For S1 show the sign-in attack and one sort or filter attack. For S3 show the request with `Origin: http://attacker.example` and the answer headers.

~~~text
#### S? <short title>
Enforced in: <file and function>
Test: <exact test name>
Requests or commands:
<http pair, curl line or shell command>
~~~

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

## 6. Uploads

TODO(Task 32): accepted types (JPEG, PNG, WebP by magic bytes), size limit (5 MiB), where files go (`UPLOAD_DIR`, outside `server/src/`), and who may open them (the booking's customer, the assigned staff member, Admin).

## 7. Sign-in

TODO(Task 32): where the front end keeps the token and why (Kiên supplies this paragraph).

## 8. Payments and reminders

TODO(Task 32): gateway (VNPay sandbox), sandbox hosts, test card, how the server confirms a payment (signature of the result that returns through the browser), and how reminders go out (`npm run reminders`, run by hand; there is no scheduler).

### Sandbox checkout

For both the 30% deposit and the 70% balance, the three payment choices (`bank_transfer`, `vnpay`, and `momo`) open the same VNPay sandbox checkout in PA4.

## 9. Product owner decisions

TODO(Task 32): a link to each post relied on and what it decided. The class-wide rulings of 2026-12-08 are recorded in `docs/api/README.md`, section 6.

## 10. Not done

TODO(Task 32): list every endpoint, rule or check that does not work. Known item so far:

The customer gallery cannot disable the 70% checkout button specifically for an unfinished photographer job. The customer booking response does not expose that status. Express checks the job on `POST /api/payments/remaining` and the gallery displays the reason when the server returns HTTP 409. For PA5, add a reviewed boolean `jobCompleted` to the customer booking contract so the gallery can explain the outstanding job and disable checkout before submission. Keep the server check authoritative.
