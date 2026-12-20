# Payments API Contract (06-payments.md)

Specification of payment processing endpoints for the DUKStudio platform, covering the 30% shoot booking deposit, the interactive sandbox test payment gateway outcomes (success/failure), and the 70% remaining balance payment settlement (serving Steps G7 and G9).

---

## 0. Fresh-Seed Prerequisite Setup (`GS-1024`)

On a fresh PA#4 seed, no bookings exist yet. Running `06-payments.md` standalone starts by proposing and accepting a slot on `c-linh-06` and creating `GS-1024` (`Chờ cọc 30%`, `deposit: 540000`).

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","text":"Studio đề xuất makeup 13:00–14:00 và chụp 14:00–16:00 ngày 24/10 tại Phòng B."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal":{"id":"prop-01","date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"pending"},"message":{"id":"…","sender":"admin","senderName":"DUKStudio","text":"…","timestamp":"…","proposal":{"id":"prop-01","date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"pending"}}}
```

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision":"accept","proposalId":"prop-01"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status":"Đã chốt lịch","proposal":{"id":"…","date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"agreed"},"message":{"id":"…","sender":"customer","senderName":"Linh","text":"…","timestamp":"…"}}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId":"c-linh-06"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-10-24","makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"previews":[],"selectedPhotoIds":[],"finalLink":null,"cancelReason":null,"createdAt":"…"}}
```

---

## 1. Initiate 30% Deposit Payment (POST /api/payments/deposit)

Initiates the server-priced 30% deposit checkout for booking `GS-1024` (Step G7). The server calculates the amount from `booking.price.deposit`. Studio shoot slots are not reserved or held until the 30% deposit payment succeeds. The response provides transaction metadata and a signed VNPay sandbox `redirectUrl` (returning to `/thanh-toan/ket-qua`).

- **Endpoint**: `POST /api/payments/deposit`
- **Permissions**: Customer role (`customer` - booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Status Code**: `200 OK` when all prerequisites are met; otherwise `409 Conflict`.
- **Request Body**:
  - `bookingId` (string, required): Target booking identifier (e.g. `GS-1024`).
  - `paymentMethod` (string, required): Payment method (`bank_transfer`, `vnpay`, `momo`).

### Active Transaction and Expiry Rules (PO clarification, 2026-12-08)

The same rules apply to deposit and remaining-balance attempts, keyed by booking and payment type:

1. A transaction is active only while its status is `pending` and the payment clock is before its `expiresAt`. The expiry returned by the API must be the same instant configured with the selected payment gateway; do not assume every gateway has a 15-minute window.
2. A successful initiation response includes `payment.expiresAt` as an ISO 8601 timestamp with an explicit UTC offset. The booking owner's `GET /api/bookings` and `GET /api/bookings/:id` responses include the corresponding `activePayment` with the original `redirectUrl`, so the UI can continue it.
3. If an active transaction already exists for the same booking and payment type, another initiation request returns `409 CONFLICT`, even if the request selects a different payment method. It creates no transaction. Enforce this check and transaction creation atomically per booking/payment type so concurrent requests from multiple tabs cannot create two active checkouts. The standard error response's message identifies the existing payment type and exact expiry; the UI continues the existing transaction rather than starting another.
4. A gateway-verified cancellation or failure changes that transaction to `failed` immediately and permits a new attempt. Closing a tab, losing connectivity, or not receiving a browser return does not constitute a failure.
5. At or after `expiresAt`, the transaction no longer blocks a new attempt. It may be marked `expired` when the server next handles it; expiry without a verified gateway result is not recorded as a gateway failure. A later verified success is handled as a late payment below.

The payment transaction statuses are `pending`, `failed`, `expired`, `paid`, `paid_unapplied` (deposit only), `received_late`, `reconciliation_pending`, and `captured_extra`. A verified result for a previously processed `vnp_TxnRef` remains idempotent and must not duplicate payment or booking side effects.

### Payment and Scheduling Clocks

The project has two independent clock bases:

- **Scheduling clock**: Uses `APP_NOW` / `server/src/config/clock.js` for the seeded scheduling story and tests that depend on the fixed story date.
- **Payment clock**: Uses advancing real time in GMT+7 for live sandbox checkout creation and for evaluating active VNPay deadlines. Tests may supply a controlled payment clock; they must not make the scheduling clock control VNPay deadlines.

For each VNPay checkout, the server creates `vnp_CreateDate` and `vnp_ExpireDate` from the payment clock, and the local `expiresAt` must equal the exact `vnp_ExpireDate` instant. `vnp_PayDate` is parsed as GMT+7 and compared with `expiresAt`. Live gateway URLs must never use a fixed story timestamp only from `APP_NOW`.

### One Applied Payment per Booking and Payment Type

Multiple signed returns may arrive in any order. After verifying signature, amount, terminal success and that the provider payment time is within that transaction's own deadline, the server must serialize confirmation per booking/payment type and re-check booking/payment state inside the same database transaction:

- The first eligible, timely capture that commits while holding the booking/payment-type lock is applied. The committed capture is final; a later callback cannot replace it, even if its `vnp_PayDate` is earlier.
- `vnp_PayDate` determines whether that specific attempt was paid before its own `expiresAt`; it does not rank competing attempts.
- A deposit capture can apply only if no deposit is already `paid` or `paid_unapplied` and no other deposit capture has committed.
- A remaining capture can apply only if no remaining balance is already `paid` and no other remaining capture has committed.
- Every later verified, timely capture for an already-settled or held stage is durable and visible to Admin reconciliation as `captured_extra`; it does not increase credited money, change `paymentStatus`, create jobs/reminder again, lock an already locked selection, or repeat chat notification.
- An unresolved `reconciliation_pending` outcome that may represent a debit blocks a new checkout for that booking/payment type until provider lookup resolves it. Once resolved as a timely success, it competes for the lock under the same first-commit rule; it cannot displace a capture already committed.
- `activePayment` is hidden immediately when the deposit or remaining stage is settled or held. This includes `paid`, `paid_unapplied`, `reconciliation_pending` that indicates a debit may be real, and final `paid`/`selectionLocked` remaining-payment state. A replacement row that remains `pending` is not an active resumable checkout once the stage is settled or held.

### Success Example — Initial Deposit Attempt (200 OK)

Customer Linh initiates an initial 30% deposit checkout. The amount is computed from the package price on the server (30%) for `GS-1024`; the pending transaction is `tx-dep-1024`.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "vnpay"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "percentage": 30, "status": "pending", "expiresAt": "2026-10-23T14:15:00+07:00", "redirectUrl": "…"}}
```

The timestamp above is illustrative only. Its value must match the configured gateway deadline; it does not establish a universal 15-minute expiry.

### Duplicate Active Deposit Example (409 Conflict)

If Linh submits another deposit request for `GS-1024` before the existing transaction expires, the API refuses to create a second transaction, even if the new request names another payment method.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "A deposit payment is already pending until 2026-10-23T14:15:00+07:00. Continue the existing payment."}}
```

The customer can retrieve the existing `activePayment` from their booking and use its original redirect URL. This refusal does not invalidate that transaction.

### Combined Validation Error Example (400 Bad Request)

Returned when both required fields (`bookingId` and `paymentMethod`) are empty or omitted.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "", "paymentMethod": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"bookingId": "Booking ID is required", "paymentMethod": "Payment method is required"}}}
```

### Individual Field Validation — Missing Booking ID (400 Bad Request)

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"bookingId": "Booking ID is required"}}}
```

### Individual Field Validation — Missing Payment Method (400 Bad Request)

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"paymentMethod": "Payment method is required"}}}
```

### Booking Not Found Example (404 Not Found)

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-9999", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Booking GS-9999 not found"}}
```

### Access Denied Example (403 Forbidden)

Returned when a non-owner user attempts to initiate deposit payment on another customer's booking.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Only the booking owner can initiate payment"}}
```

---

## 2. [PA#3 Mock Legacy — Retired in PA#4] Test Payment Gateway Outcome (POST /api/payments/test-result)

> **PA#4 Scope Note**: `POST /api/payments/test-result` was used only by the PA#3 mock server (`/payment/test`). In PA#4, this endpoint is retired and replaced by signed VNPay sandbox verification at `POST /api/payments/vnpay/return` (Section 4) so a client cannot self-assert payment success (R8). The examples below are kept in non-executable `text` blocks for PA#3 reference only.

```text
POST /api/payments/test-result
{"transactionId": "tx-dep-1024", "result": "success"}
```

---

## 3. Initiate 70% Remaining Balance Payment (POST /api/payments/remaining)

Initiates checkout for the remaining 70% balance (1,260,000 VND on `GS-1024`) after the shoot and successful deposit (Step G9). The server permits this payment only after the photographer job is `Hoàn thành` and the customer has saved a non-empty selection of preview photos. The amount is the server-calculated 70% remainder. Preconditions are checked in order: deposit, photographer job completion, then photo selection. Before all conditions are met, the endpoint returns `409 Conflict`; the client must keep the payment action disabled and explain the first unmet condition. The active-transaction and expiry rules above also apply to this payment type.

- **Endpoint**: `POST /api/payments/remaining`
- **Permissions**: Customer role (`customer` - booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Status Code**: `200 OK` when all prerequisites are met; otherwise `409 Conflict`.
- **Request Body**:
  - `bookingId` (string, required): Target booking identifier (e.g. `GS-1024`).
  - `paymentMethod` (string, required): Payment method (`bank_transfer`, `vnpay`, `momo`).

### Prerequisite Rules & Lifecycle

1. **Deposit Prerequisite**: The 30% deposit must have already been settled (`hasDeposit: true`). If attempted while deposit is unpaid, the API returns `409 Conflict`.
2. **Double-Payment Guard**: If the remaining balance has already been paid (`hasFinalPayment: true`), subsequent remaining balance requests return `409 Conflict`.
3. The photographer job linked to the booking must be `Hoàn thành`.
4. The customer must have saved at least one selected photo. Both conditions are enforced by the server; failure returns `409 Conflict`.

### Preconditions Not Met Example (409 Conflict)

On the fresh-seed setup, `GS-1024` exists but its deposit is unpaid. The first unmet prerequisite is the deposit; the endpoint returns this runnable refusal without relying on a seeded job or photo selection.

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "The 30% deposit must be paid before the remaining balance"}}
```

### Combined Validation Error Example (400 Bad Request)

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "", "paymentMethod": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"bookingId": "Booking ID is required", "paymentMethod": "Payment method is required"}}}
```

### Individual Field Validation — Missing Booking ID (400 Bad Request)

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"bookingId": "Booking ID is required"}}}
```

### Individual Field Validation — Missing Payment Method (400 Bad Request)

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment payload", "fields": {"paymentMethod": "Payment method is required"}}}
```

### Booking Not Found Example (404 Not Found)

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-9999", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Booking GS-9999 not found"}}
```

### Successful Remaining Payment Walkthrough (Non-Executable — Requires Paid Deposit and Photo Selection)

After a signed deposit success has created `GS-1024`'s jobs, the photographer job is complete, and the customer has saved photo selections, `POST /api/payments/remaining` returns a pending transaction for `booking.price.remaining` (70%) and a signed VNPay sandbox `redirectUrl` (returning to `/thanh-toan/ket-qua`). This state-dependent success is a walkthrough, not a fresh-seed contract-check request:

```json
{
  "payment": {
    "transactionId": "tx-rem-1024",
    "bookingId": "GS-1024",
    "type": "remaining",
    "amount": 1260000,
    "percentage": 70,
    "status": "pending",
    "expiresAt": "2026-10-24T18:15:00+07:00",
    "redirectUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?..."
  }
}
```

As with a deposit, the returned deadline is illustrative and must match the configured gateway expiry.

When `POST /api/payments/vnpay/return` confirms this 70% payment, `paymentStatus` becomes `Đã thanh toán đủ`, photo selection is locked (`selectionLocked: true`, subsequent `POST /api/gallery/:id/select` returns `409` per R6), and `booking.status` remains `Đã đặt lịch` until the customer confirms receipt via `POST /api/gallery/:id/receive`.

---

## 4. Verify VNPay Sandbox Return (POST /api/payments/vnpay/return)

Verifies the VNPay sandbox browser return parameters forwarded by the front end from `/thanh-toan/ket-qua` (PA#4 R4 & R8; replaces internet IPN callbacks). The server **never trusts `vnp_ResponseCode=00`, `vnp_TransactionStatus=00`, or URL flags alone**: it verifies the `vnp_SecureHash` HMAC-SHA512 signature over sorted `vnp_*` parameters (preserving all returned values as strings) using `crypto.timingSafeEqual`, looks up `vnp_TxnRef` in `payments`, and verifies `vnp_Amount` equals the server-computed booking amount × 100.

- **Endpoint**: `POST /api/payments/vnpay/return`
- **Permissions**: Customer role (`customer` — transaction/booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body** (all `vnp_*` values preserved as strings from VNPay query parameters):
  - `vnp_TxnRef` (string, required): Unique transaction reference created by `POST /api/payments/deposit` or `POST /api/payments/remaining`.
  - `vnp_Amount` (string, required): Payment amount in VNPay units (`String(amount * 100)`).
  - `vnp_ResponseCode` (string, required): VNPay response code (`"00"` for success).
  - `vnp_TransactionStatus` (string, required): VNPay transaction status (`"00"` for completed payment). Both `vnp_ResponseCode === "00"` and `vnp_TransactionStatus === "00"` are required for success.
  - `vnp_SecureHash` (string, required): HMAC-SHA512 signature over sorted `vnp_*` parameters (excluding `vnp_SecureHash` / `vnp_SecureHashType`).
  - `vnp_PayDate` (string, optional, `YYYYMMDDHHmmss`): Signed VNPay transaction time, interpreted as Vietnam time (UTC+07:00), used to compare a verified capture with `expiresAt`. VNPay may omit this field, so its absence starts reconciliation instead of changing booking state.
  - Any additional `vnp_*` fields returned by VNPay sandbox (e.g. `vnp_TmnCode`, `vnp_BankCode`, `vnp_TransactionNo`, `vnp_OrderInfo`) must be forwarded unchanged as strings so the HMAC-SHA512 digest matches.
- **Rules & PO Defaults (Q1, Q2, R4, R6, R8)**:
  - **Signature, Amount & Timestamp Validation (R8)**: Missing or invalid `vnp_SecureHash` returns `400` (`fields.vnp_SecureHash`). After signature verification passes, a mismatched `vnp_Amount` returns `400` (`fields.vnp_Amount`). Unknown `vnp_TxnRef` returns `404`. A successful result with missing or malformed `vnp_PayDate` does not return `400` for the missing transaction result; it records `reconciliation_pending` and starts provider lookup.
  - **Same-Reference Idempotency vs. Competing Slot Concurrency (R8, R4)**:
    - *Same `vnp_TxnRef` replay*: Protected by `UNIQUE(txn_ref)` inside a DB transaction. Re-sending an already-processed `vnp_TxnRef` returns `200 OK` with `already_applied: true` and does not duplicate side effects. A replay of an unresolved Q2 `paid_unapplied` result reports that unresolved state. After `PATCH /api/bookings/:id` successfully recovers it, a replay reports the resolved `paid` payment and the booking's current state/date instead of the obsolete slot-conflict outcome.
    - *Competing attempts with distinct `vnp_TxnRef`s or reschedules*: Two different bookings (e.g. `GS-1024` with `tx-dep-1024` and `GS-1025` with `tx-dep-1025`) or a competing `PATCH /api/bookings/:id` reschedule targeting overlapping staff/room/date resources MUST serialize the R1 clash check and slot write (using a `SERIALIZABLE` transaction or resource-level lock on staff/room/date) so at most one booking can hold the slot.
  - **Failed / Cancelled Payment (Q1 — Payment-Type Specific)**: Only a verified terminal outcome unlocks retry. Terminal cancellation/failure examples include `vnp_ResponseCode=24` and a verified lookup that establishes no debit. On such an outcome, the transaction is marked `failed`, `retryable: true`, and the booking preserves its exact prior state. The customer may initiate a new attempt immediately:
    - *Failed deposit*: booking remains `Chờ cọc 30%` (`paymentStatus: "Chưa cọc"`).
    - *Failed 70% remaining balance*: booking remains at its existing status (`Đã đặt lịch`, `paymentStatus: "Đã cọc 30%"`), and saved `selectedPhotoIds` are preserved.
  - **Suspicious or Unresolved VNPay Outcome**: `vnp_ResponseCode=07`, a nonterminal `vnp_TransactionStatus` (such as `01`), or a success result whose provider lookup is still unresolved must not be marked terminal failure or immediately retryable. Preserve the booking, do not credit the deposit or remaining 70%, and record `reconciliation_pending` with the verified provider fields. Admin sees the record in `reconciliationPayments` under the booking detail. The server must not allow another checkout until provider outcome and timing are known. If lookup confirms no debit or a terminal cancellation, mark `failed` and allow retry. If lookup confirms a debit and valid `vnp_PayDate`, process it by the deadline rules below. If lookup confirms a debit but timing remains unavailable, keep `reconciliation_pending`; never infer success from the browser URL alone.
  - **Late Successful Payment (PO clarification, 2026-12-08)**: After signature and amount verification, compare the signed `vnp_PayDate` with that transaction's `expiresAt`. If `vnp_PayDate` is later than the deadline, record the transaction as `received_late` and return `200 OK`; do not apply it to the booking or count it toward either the 30% deposit or 70% balance. The booking's status, `paymentStatus`, jobs, reminder, and photo selections remain unchanged. The customer may make a new attempt if its normal prerequisites are met. Include the amount and provider transaction time in the Admin's `GET /api/bookings/:id` `latePayments` field; the Admin UI displays `Đã nhận sau hạn: {amount}đ — hoàn tiền ngoài hệ thống`. A separate payment-monitoring screen is not required. A verified payment timestamp at or before `expiresAt` is timely even if the browser return reaches the server later.
  - **Deposit Success & Slot Recheck (R4, Q2)**: On a timely, valid `vnp_ResponseCode === "00"` and `vnp_TransactionStatus === "00"` for a deposit, the server runs R1 clash check inside the serialized transaction:
    - **Slot free**: Booking transitions to `Đã đặt lịch` (`paymentStatus: "Đã cọc 30%"`), staff jobs are assigned, and an appointment reminder is created at `reminderHoursBefore` (default **24 hours**) before the **earliest** appointment milestone (`makeup.start` if present, otherwise `shoot.start`).
    - **Slot taken in the meantime (Q2)**: The transaction is recorded as `paid_unapplied`, booking remains `Chờ cọc 30%` (`paymentStatus: "Chưa cọc"`), and `200 OK` returns `{already_applied: false, slot_conflict: true, payment: {…, status: "paid_unapplied"}, booking: {id, status: "Chờ cọc 30%", paymentStatus: "Chưa cọc", unappliedDeposit: {transactionId, amount, receivedAt}}, explanation: "…", suggestions: [{time, text, makeup, shoot}, …]}` (using the same `suggestions` item shape as `04-schedule.md`). The customer-facing booking must show `Đã nhận cọc {amount}đ nhưng lịch vừa bị trùng, studio sẽ liên hệ đổi giờ`; hide the deposit-payment action while this payment remains unapplied. While an unresolved `paid_unapplied` deposit exists on the booking, new deposit checkout is blocked (`409`). A conflicting `PATCH /api/bookings/:id` returns `409` and preserves the original schedule and `paid_unapplied` payment without jobs, reminders, or chat notification. A successful reschedule atomically reserves the new slot, applies the existing payment, removes `unappliedDeposit`, changes the booking to `Đã đặt lịch` / `Đã cọc 30%`, creates jobs and the reminder exactly once, and sends the agreed chat notification (refund is out of scope).
  - **Remaining 70% Success (R6)**: Marks transaction `paid`, sets `paymentStatus: "Đã thanh toán đủ"`, locks photo selection (`selectionLocked: true`, subsequent `POST /api/gallery/:id/select` returns `409`), and keeps `booking.status: "Đã đặt lịch"` until `POST /api/gallery/:id/receive`.

### Illustrative Signed Walkthrough (Non-Executable — Requires `VNP_HASH_SECRET`)

> Note: Because `vnp_SecureHash` depends on the secret `VNP_HASH_SECRET` (never committed to the repo), signed `200 OK` cases below are documented in non-executable `text` blocks for the sandbox walkthrough and integration tests.

```text
# 1) Deposit success (slot free)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_PayDate": "20261023140500", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": false, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 2) Idempotent replay of the same vnp_TxnRef (no duplicate job/reminder)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_PayDate": "20261023140500", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": true, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 3) Competing bookings with distinct txn_refs sharing one slot (serialized R1 + Q2)
# The setup in this file creates GS-1024. Create GS-1025 in this same scenario:
POST /api/conversations
Authorization: Bearer {{token:linh}}
{"packageId":"pkg-tn-premium","preferredDate":"2026-10-24","preferredTime":"14:00","extras":["ex-makeup"],"message":"Em muốn đặt gói tốt nghiệp ngày 24/10."}
-> 201 Created, new conversation c-linh-07
POST /api/conversations/c-linh-07/propose-time
{"date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","text":"Đề xuất cùng khung giờ để kiểm tra tranh chấp."}
-> 200 OK, proposal prop-02 pending
POST /api/conversations/c-linh-07/respond-proposal
Authorization: Bearer {{token:linh}}
{"decision":"accept","proposalId":"prop-02"}
-> 200 OK
POST /api/bookings
Authorization: Bearer {{token:thao}}
{"conversationId":"c-linh-07"}
-> 201 Created, booking GS-1025
POST /api/payments/deposit
{"bookingId":"GS-1025","paymentMethod":"vnpay"}
-> 200 OK, transaction tx-dep-1025
# Booking GS-1024 (tx-dep-1024) and Booking GS-1025 (tx-dep-1025) target the same Mai 13:00 / Tuấn Phòng B 14:00 slot.
# Serialized transaction ensures GS-1024 wins ("paid", "Đã đặt lịch"); GS-1025 sees the slot taken and gets Q2:
-> 200 OK (for GS-1025 / tx-dep-1025)
{"already_applied": false, "slot_conflict": true, "payment": {"transactionId": "tx-dep-1025", "bookingId": "GS-1025", "type": "deposit", "amount": 540000, "status": "paid_unapplied"}, "booking": {"id": "GS-1025", "status": "Chờ cọc 30%", "paymentStatus": "Chưa cọc", "unappliedDeposit": {"transactionId": "tx-dep-1025", "amount": 540000, "receivedAt": "2026-10-23T14:05:00+07:00"}}, "explanation": "14:00 bị trùng vì Mai/Tuấn đã có booking Đã đặt lịch.", "suggestions": [{"time": "16:00", "text": "…", "makeup": {"start": "15:00", "end": "16:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"start": "16:00", "end": "18:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "room-b", "roomName": "Phòng B"}}]}

# 4) A second reschedule clash preserves the original GS-1025 booking and payment state
PATCH /api/bookings/GS-1025
{"date": "2026-10-24", "time": "09:00"}
-> 409 Conflict
{"error": {"code": "CONFLICT", "message": "09:00 bị trùng vì Mai bận 08:00–12:00, mà gói Premium cần trang điểm 08:00–09:00."}}
# GS-1025 remains at its original date/time with payment status paid_unapplied.

# 5) Successful Q2 recovery to a free slot, then replay the original signed result
PATCH /api/bookings/GS-1025
{"date": "2026-10-25", "time": "14:00"}
-> 200 OK
{"booking": {"id": "GS-1025", "date": "2026-10-25", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}
# Create GS-1025's jobs and reminder once; notify its customer once.
POST /api/payments/vnpay/return (same signed tx-dep-1025)
-> 200 OK
{"already_applied": true, "payment": {"transactionId": "tx-dep-1025", "bookingId": "GS-1025", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1025", "date": "2026-10-25", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 6) Failed 70% remaining balance (preserves Đã đặt lịch, Đã cọc 30%, and selectedPhotoIds)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-rem-1024-fail", "vnp_Amount": "126000000", "vnp_ResponseCode": "24", "vnp_TransactionStatus": "02", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": false, "payment": {"transactionId": "tx-rem-1024-fail", "bookingId": "GS-1024", "type": "remaining", "amount": 1260000, "status": "failed"}, "message": "Payment cancelled or failed; you can retry.", "retryable": true, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 7) Successful 70% remaining balance (R6 locks selection)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-rem-1024", "vnp_Amount": "126000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_PayDate": "20261024180500", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": false, "payment": {"transactionId": "tx-rem-1024", "bookingId": "GS-1024", "type": "remaining", "amount": 1260000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã thanh toán đủ", "selectionLocked": true}}

# 8) Alternative outcome for the pending tx-dep-1024 from step 1 (run from fresh setup instead)
# Its expiresAt is 2026-10-23T14:15:00+07:00; do not run both the timely-success and late branches.
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_PayDate": "20261023141600", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": false, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "received_late"}, "message": "Payment was received after its deadline and was not applied to the booking.", "booking": {"id": "GS-1024", "status": "Chờ cọc 30%", "paymentStatus": "Chưa cọc"}}
# Admin GET /api/bookings/GS-1024 includes:
GET /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
-> 200 OK
{"booking": {"id": "GS-1024", "latePayments": [{"transactionId": "tx-dep-1024", "type": "deposit", "amount": 540000, "receivedAt": "2026-10-23T14:16:00+07:00", "status": "received_late"}]}}
# The Admin UI shows: "Đã nhận sau hạn: 540.000đ — hoàn tiền ngoài hệ thống".

# 9) Tampered amount after valid signature (rejected before state change)
POST /api/payments/vnpay/return (signed with matching VNP_HASH_SECRET for vnp_Amount="100000")
-> 400 Bad Request
{"error": {"code": "BAD_REQUEST", "message": "Payment amount does not match booking", "fields": {"vnp_Amount": "Amount does not match expected booking amount"}}}

# 10) Two timely deposit captures: A callback commits first
# A expires at 14:15 and was paid at 14:14. B is created after A expires,
# expires at 14:31, and is paid at 14:16. Both are timely under their own deadlines.
POST /api/payments/vnpay/return (A callback arrives first)
{"vnp_TxnRef":"tx-dep-A","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261023141400","vnp_SecureHash":"<hmac-sha512-A>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-A","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"paid"},"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
POST /api/payments/vnpay/return (B callback arrives second)
{"vnp_TxnRef":"tx-dep-B","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261023141600","vnp_SecureHash":"<hmac-sha512-B>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-B","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"captured_extra"},"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}

# Alternative branch: reset to a fresh seed and recreate GS-1024; B commits first.
POST /api/payments/vnpay/return (B callback arrives first)
{"vnp_TxnRef":"tx-dep-B","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261023141600","vnp_SecureHash":"<hmac-sha512-B>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-B","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"paid"},"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
POST /api/payments/vnpay/return (A callback arrives second)
{"vnp_TxnRef":"tx-dep-A","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261023141400","vnp_SecureHash":"<hmac-sha512-A>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-A","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"captured_extra"},"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
# The committed capture stays final even though A's provider time is earlier. The slot, credited deposit and downstream jobs/reminder remain applied once.

# 11) Remaining 70% replacement captures: A callback commits first
# A expires at 18:15 and was paid at 18:14. B is created after A expires,
# expires at 18:31, and is paid at 18:16. Both are timely under their own deadlines.
POST /api/payments/vnpay/return (A callback arrives first)
{"vnp_TxnRef":"tx-rem-A","vnp_Amount":"126000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261024181400","vnp_SecureHash":"<hmac-sha512-A>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-rem-A","bookingId":"GS-1024","type":"remaining","amount":1260000,"status":"paid"},"booking":{"id":"GS-1024","paymentStatus":"Đã thanh toán đủ","selectionLocked":true}}
POST /api/payments/vnpay/return (B callback arrives second)
{"vnp_TxnRef":"tx-rem-B","vnp_Amount":"126000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261024181600","vnp_SecureHash":"<hmac-sha512-B>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-rem-B","bookingId":"GS-1024","type":"remaining","amount":1260000,"status":"captured_extra"},"booking":{"id":"GS-1024","paymentStatus":"Đã thanh toán đủ","selectionLocked":true}}

# Alternative branch: reset to a fresh seed and recreate the paid, photo-selected GS-1024; B commits first.
POST /api/payments/vnpay/return (B callback arrives first)
{"vnp_TxnRef":"tx-rem-B","vnp_Amount":"126000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261024181600","vnp_SecureHash":"<hmac-sha512-B>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-rem-B","bookingId":"GS-1024","type":"remaining","amount":1260000,"status":"paid"},"booking":{"id":"GS-1024","paymentStatus":"Đã thanh toán đủ","selectionLocked":true}}
POST /api/payments/vnpay/return (A callback arrives second)
{"vnp_TxnRef":"tx-rem-A","vnp_Amount":"126000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_PayDate":"20261024181400","vnp_SecureHash":"<hmac-sha512-A>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-rem-A","bookingId":"GS-1024","type":"remaining","amount":1260000,"status":"captured_extra"},"booking":{"id":"GS-1024","paymentStatus":"Đã thanh toán đủ","selectionLocked":true}}
# The committed capture stays final even though A's provider time is earlier. Credited 70% and selection lock remain applied once.

# 12) Suspicious or unfinished capture and success result missing vnp_PayDate
POST /api/payments/vnpay/return
{"vnp_TxnRef":"tx-dep-07","vnp_Amount":"54000000","vnp_ResponseCode":"07","vnp_TransactionStatus":"01","vnp_SecureHash":"<hmac-sha512>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-07","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"reconciliation_pending"},"retryable":false,"booking":{"id":"GS-1024","status":"Chờ cọc 30%","paymentStatus":"Chưa cọc"}}
POST /api/payments/vnpay/return
{"vnp_TxnRef":"tx-dep-no-date","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_SecureHash":"<hmac-sha512>"}
-> 200 OK
{"already_applied":false,"payment":{"transactionId":"tx-dep-no-date","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"reconciliation_pending"},"retryable":false,"booking":{"id":"GS-1024","status":"Chờ cọc 30%","paymentStatus":"Chưa cọc"}}
# Neither case credits the deposit or permits retry. Provider lookup determines failed, timely paid, late, or extra-capture.
```

### Invalid or Missing Signature Example (400 Bad Request)

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "invalid-signature"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid VNPay signature", "fields": {"vnp_SecureHash": "Signature verification failed"}}}
```

### Missing Required VNPay Fields Example (400 Bad Request)

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid VNPay return payload", "fields": {"vnp_TxnRef": "Transaction reference is required", "vnp_Amount": "Amount is required", "vnp_ResponseCode": "Response code is required", "vnp_TransactionStatus": "Transaction status is required", "vnp_SecureHash": "Signature is required"}}}
```

---

## Changes

- **2026-11-26** (Bích Diệp):
  - Revised `docs/api/06-payments.md` to ensure sequential state consistency and strict alignment with `AGENTS.md`.
  - Removed any claim that shoot slots are held before deposit succeeds; clarified that studio slots are held only upon successful deposit payment.
  - Separated failed and successful transactions: simulated failure uses `tx-dep-1023-fail`, followed by an explicit deposit retry request generating `tx-dep-1023` before its successful result example.
  - Aligned booking status names strictly with `AGENTS.md` and `seed.json` (`Chờ cọc 30%` and `Đã đặt lịch`), removing invented status labels.
  - Documented status code `200 OK` for payment initiation as a successful operation returning transaction session metadata and relative client redirect route `/payment/test`.
  - Clarified that the remaining-payment example verifies the deposit prerequisite only; the full G9 selection-before-payment journey cannot be demonstrated in a single alphabetical contract-check run because `09-gallery.md` follows this file.

- **2026-11-27**:
  - Added the PO's remaining-payment prerequisites: the photographer job must be `Hoàn thành` and at least one photo selection must be saved; the mock enforces both and leaves booking status unchanged after successful payment.
  - Updated the runnable deposit-payment examples to use seeded booking GS-1024 and retry IDs `tx-dep-1024-fail` / `tx-dep-1024`.

- **2026-12-09**:
  - Retired `POST /api/payments/test-result` to PA#3 mock history (non-executable) and updated `POST /api/payments/deposit` / `POST /api/payments/remaining` to return signed VNPay sandbox `redirectUrl` values (returning to `/thanh-toan/ket-qua`).
  - Added Section 0 fresh-seed prerequisite setup (`propose-time` → `respond-proposal` → `POST /api/bookings` creating `GS-1024`) so `06-payments.md` runs standalone on a fresh PA#4 seed.
  - Added `POST /api/payments/vnpay/return` requiring both `vnp_ResponseCode === "00"` and `vnp_TransactionStatus === "00"`, string preservation for HMAC-SHA512, separate signature vs. amount validation, `UNIQUE(txn_ref)` replay idempotency vs. serialized resource-level concurrency for competing `txn_ref`s/reschedules, payment-type-specific Q1 failures (preserving `Đã đặt lịch` & selections on 70% failure), Q2 `paid_unapplied` + `suggestions` + reschedule resolution, R4 (24h before earliest milestone), and R6 (70% locks selection).

- **2026-12-10**:
  - Aligned the runnable remaining-payment refusal with fresh `GS-1024` (unpaid deposit) and moved the success state to a signed-deposit/photo-selection walkthrough.
  - Specified Q2 replay semantics after recovery and added the failed-reschedule, successful-recovery and replay sequence; the second booking is created from this file's own fresh-seed setup.

- **2026-12-11**:
  - Added one-active-transaction rules for deposit and balance checkouts, gateway-matched `expiresAt`, retry behavior for verified failures, and explicit handling of browser closure/network loss.
  - Added signed `vnp_PayDate` deadline comparison, `received_late` reconciliation behavior, Admin booking-detail fields, and customer-visible Q2 paid-but-unapplied deposit details without changing booking status values or adding endpoints.

- **2026-12-12**:
  - Added independent payment and scheduling clocks.
  - Made the first eligible, timely capture to commit under the booking/payment-type lock final; later captures cannot replace it, regardless of earlier provider payment time. Added both callback orders for deposit and remaining payment.
  - Added `reconciliation_pending`, `captured_extra`, suspicious/unfinished VNPay outcomes, and missing `vnp_PayDate` reconciliation paths.
  - Clarified provider `receivedAt` versus server `observedAt` timestamps in Admin reconciliation responses.

- **2026-12-20** (Diệp):
  - Kept `"proposalId":"prop-01"` in the Section 0 fresh-seed setup to match deterministic sequential proposal IDs (`prop-01`, `prop-02`, ...) so `06-payments.md` runs standalone with the course's unmodified `contract-check.mjs`. (Running the payment initiation and invalid-signature examples requires `VNP_TMN_CODE`, `VNP_HASH_SECRET`, `VNP_URL`, and `VNP_RETURN_URL` configured for the sandbox environment.)
