# Payments API Contract (06-payments.md)

Specification of payment processing endpoints for the DUKStudio platform, covering the 30% shoot booking deposit, the interactive sandbox test payment gateway outcomes (success/failure), and the 70% remaining balance payment settlement (serving Steps G7 and G9).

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

### Success Example — Initial Deposit Attempt (200 OK)

Customer Linh initiates an initial 30% deposit checkout. Amount is computed from the package price on the server (30%). for booking `GS-1024`. A pending transaction `tx-dep-1024-fail` is created for subsequent simulation.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024-fail", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "percentage": 30, "status": "pending", "redirectUrl": "…"}}
```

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

Initiates checkout for the remaining 70% balance (1,260,000 VND on `GS-1023`) after the shoot and successful deposit (Step G9). The server permits this payment only after the photographer job is `Hoàn thành` and the customer has saved a non-empty selection of preview photos. The amount is the server-calculated 70% remainder. Before these conditions are met, the endpoint returns `409 Conflict`; the client must keep the payment action disabled and explain both unmet conditions.

- **Endpoint**: `POST /api/payments/remaining`
- **Permissions**: Customer role (`customer` - booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Status Code**: `200 OK` when all prerequisites are met; otherwise `409 Conflict`.
- **Request Body**:
  - `bookingId` (string, required): Target booking identifier (e.g. `GS-1023`).
  - `paymentMethod` (string, required): Payment method (`bank_transfer`, `vnpay`, `momo`).

### Prerequisite Rules & Lifecycle

1. **Deposit Prerequisite**: The 30% deposit must have already been settled (`hasDeposit: true`). If attempted while deposit is unpaid, the API returns `409 Conflict`.
2. **Double-Payment Guard**: If the remaining balance has already been paid (`hasFinalPayment: true`), subsequent remaining balance requests return `409 Conflict`.
3. The photographer job linked to the booking must be `Hoàn thành`.
4. The customer must have saved at least one selected photo. Both conditions are enforced by the server; failure returns `409 Conflict`.

### Preconditions Not Met Example (409 Conflict)

For seeded booking `GS-1023`, the photographer job is complete but no photo selection has been saved. The server rejects payment; after selection, the endpoint can create a transaction for the server-calculated remainder.

```http
POST /api/payments/remaining
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1023", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Paying the remaining balance requires the photography job to be complete and photo selections to be saved"}}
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

{"bookingId": "GS-1023"}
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

### Successful Remaining Payment

After the photographer job is complete and the customer has saved photo selections, `POST /api/payments/remaining` returns a pending transaction for `booking.price.remaining` (70%) and a signed VNPay sandbox `redirectUrl` (returning to `/thanh-toan/ket-qua`):

```json
{
  "payment": {
    "transactionId": "tx-rem-1023",
    "bookingId": "GS-1023",
    "type": "remaining",
    "amount": 1260000,
    "percentage": 70,
    "status": "pending",
    "redirectUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?..."
  }
}
```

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
  - Any additional `vnp_*` fields returned by VNPay sandbox (e.g. `vnp_TmnCode`, `vnp_BankCode`, `vnp_PayDate`, `vnp_TransactionNo`, `vnp_OrderInfo`) must be forwarded unchanged as strings so the HMAC-SHA512 digest matches.
- **Rules & PO Defaults (Q1, Q2, R4, R6, R8)**:
  - **Signature & Amount Validation (R8)**: Missing or invalid `vnp_SecureHash` returns `400` (`fields.vnp_SecureHash`). After signature verification passes, a mismatched `vnp_Amount` returns `400` (`fields.vnp_Amount`). Unknown `vnp_TxnRef` returns `404`.
  - **Idempotency & Concurrency (R8, R4)**: Execution runs inside a database transaction with `UNIQUE(txn_ref)` protection so concurrent confirmations for the same slot can hold the slot at most once. Re-sending an already-processed `vnp_TxnRef` returns `200 OK` with `already_applied: true` and the stored outcome without duplicating side effects (including when the initial outcome was failed or Q2 `slot_conflict`).
  - **Failed / Cancelled Payment (Q1)**: When signature is valid but `vnp_ResponseCode !== "00"` or `vnp_TransactionStatus !== "00"`, the transaction is marked `failed`, booking remains `Chờ cọc 30%` (`paymentStatus` unchanged), and `200 OK` returns `{already_applied: false, payment: {…, status: "failed"}, message: "…", retryable: true, booking: {id, status, paymentStatus}}`.
  - **Deposit Success & Slot Recheck (R4, Q2)**: On valid `vnp_ResponseCode === "00"` and `vnp_TransactionStatus === "00"` for a deposit, the server runs R1 clash check inside the transaction:
    - **Slot free**: Booking transitions to `Đã đặt lịch` (`paymentStatus: "Đã cọc 30%"`), staff jobs are assigned, and an appointment reminder is created at `reminderHoursBefore` (default **24 hours**) before the **earliest** appointment milestone (`makeup.start` if present, otherwise `shoot.start`).
    - **Slot taken in the meantime (Q2)**: The transaction is recorded as `paid_unapplied`, booking remains `Chờ cọc 30%`, and `200 OK` returns `{already_applied: false, slot_conflict: true, payment: {…, status: "paid_unapplied"}, booking: {id, status: "Chờ cọc 30%", paymentStatus: "Chưa cọc"}, explanation: "…", suggestions: […]}`. While an unresolved `paid_unapplied` deposit exists on the booking, deposit checkout cannot be retried (`409`); Admin contacts the customer in chat (refund is out of scope).
  - **Remaining 70% Success (R6)**: Marks transaction `paid`, sets `paymentStatus: "Đã thanh toán đủ"`, locks photo selection (`selectionLocked: true`), and keeps `booking.status: "Đã đặt lịch"` until `POST /api/gallery/:id/receive`.

### Illustrative Signed Walkthrough (Non-Executable — Requires `VNP_HASH_SECRET`)

> Note: Because `vnp_SecureHash` depends on the secret `VNP_HASH_SECRET` (never committed to the repo), signed `200 OK` cases below are documented in non-executable `text` blocks for the sandbox walkthrough and integration tests.

```text
# 1) Deposit success (slot free)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": false, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 2) Idempotent replay of the same vnp_TxnRef (no duplicate job/reminder)
POST /api/payments/vnpay/return
{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "<hmac-sha512>"}
-> 200 OK
{"already_applied": true, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "paymentStatus": "Đã cọc 30%"}}

# 3) Q2: Valid deposit payment, but slot taken in the meantime
-> 200 OK
{"already_applied": false, "slot_conflict": true, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid_unapplied"}, "booking": {"id": "GS-1024", "status": "Chờ cọc 30%", "paymentStatus": "Chưa cọc"}, "explanation": "…", "suggestions": […]}

# 4) Tampered amount after valid signature (rejected before state change)
POST /api/payments/vnpay/return (signed with matching VNP_HASH_SECRET for vnp_Amount="100000")
-> 400 Bad Request
{"error": {"code": "BAD_REQUEST", "message": "Payment amount does not match booking", "fields": {"vnp_Amount": "Amount does not match expected booking amount"}}}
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
  - Added `POST /api/payments/vnpay/return` requiring both `vnp_ResponseCode === "00"` and `vnp_TransactionStatus === "00"`, string preservation for HMAC-SHA512, separate signature vs. amount validation, DB-transaction idempotency (`already_applied: true`), Q1/Q2/R4 (24h before earliest milestone) and R6 (70% locks selection) response shapes.
  - Note for fresh PA#4 seed: since PA#4 seed creates no initial bookings, running examples on `GS-1024` or `GS-1023` on a fresh seed starts with the prerequisite requests that create the conversation, proposal, and booking.
