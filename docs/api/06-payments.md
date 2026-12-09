# Payments API Contract (06-payments.md)

Specification of payment processing endpoints for the DUKStudio platform, covering the 30% shoot booking deposit, the interactive sandbox test payment gateway outcomes (success/failure), and the 70% remaining balance payment settlement (serving Steps G7 and G9).

---

## 1. Initiate 30% Deposit Payment (POST /api/payments/deposit)

Initiates the server-priced 30% deposit checkout for booking `GS-1024` (Step G7). The server calculates the amount from `booking.price.deposit`. Studio shoot slots are not reserved or held until the 30% deposit payment succeeds. The response provides transaction metadata and the relative client route `/payment/test` as the redirect destination for interactive payment sandbox simulation.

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

{"payment": {"transactionId": "tx-dep-1024-fail", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "percentage": 30, "status": "pending", "redirectUrl": "/payment/test"}}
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

## 2. Handle Test Payment Gateway Outcome (POST /api/payments/test-result)

Processes the simulated payment result dispatched by the interactive client sandbox at `/payment/test` (serving Steps G7 and G9). The `/payment/test` path is a relative client route where the customer interacts with simulated "Success" or "Failure" gateway controls, which then submit this API request. Terminal transactions cannot be transitioned to multiple opposing outcomes; retries require creating a separate transaction.

- **Endpoint**: `POST /api/payments/test-result`
- **Permissions**: Customer role (`customer` - transaction owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `transactionId` (string, required): Existing pending transaction identifier.
  - `result` (string, required): Gateway outcome result (`success` or `failure`).

### Simulated Failure Outcome Example (200 OK)

Customer simulates a failed transaction outcome for `tx-dep-1024-fail` in `/payment/test`. The transaction is marked `failed`. Booking remains in pending deposit status (`Chờ cọc 30%`), and shoot slot is not held.

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"transactionId": "tx-dep-1024-fail", "result": "failure"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024-fail", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "failed"}, "message": "Payment failed. Your booking status is unchanged; you can retry.", "retryable": true, "booking": {"id": "GS-1024", "status": "Chờ cọc 30%", "hasDeposit": false}}
```

### Retry Deposit Payment Initiation (200 OK)

Following the failed transaction, Customer Linh retries the deposit payment. A new active transaction `tx-dep-1024` is created with status `pending`.

```http
POST /api/payments/deposit
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "paymentMethod": "bank_transfer"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "percentage": 30, "status": "pending", "redirectUrl": "/payment/test"}}
```

### Simulated Success Outcome Example (200 OK)

Customer simulates a successful deposit transaction on the new transaction `tx-dep-1024`. Booking status transitions to `Đã đặt lịch` with `hasDeposit: true`.

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"transactionId": "tx-dep-1024", "result": "success"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid", "paidAt": "2026-10-21T10:00:00Z"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "hasDeposit": true}}
```

### Combined Validation Error Example (400 Bad Request)

Returned when both required fields (`transactionId` and `result`) are empty or missing.

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"transactionId": "", "result": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment result payload", "fields": {"transactionId": "Transaction ID is required", "result": "Result must be 'success' or 'failure'"}}}
```

### Individual Field Validation — Missing Transaction ID (400 Bad Request)

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"result": "success"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment result payload", "fields": {"transactionId": "Transaction ID is required"}}}
```

### Individual Field Validation — Invalid Result Value (400 Bad Request)

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"transactionId": "tx-dep-1024", "result": "unknown_status"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid payment result payload", "fields": {"result": "Result must be 'success' or 'failure'"}}}
```

### Transaction Not Found Example (404 Not Found)

```http
POST /api/payments/test-result
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"transactionId": "tx-9999", "result": "success"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Transaction tx-9999 not found"}}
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

After the photographer job is complete and the customer has saved photo selections, the endpoint returns a pending transaction for `booking.price.remaining`. A successful test result marks the payment paid and leaves the booking status unchanged.

---

## 4. Verify VNPay Sandbox Return (POST /api/payments/vnpay/return)

Verifies the VNPay sandbox browser return parameters forwarded by the front end from `/thanh-toan/ket-qua` (PA#4 R4 & R8; replaces internet IPN callbacks). The server **never trusts `vnp_ResponseCode=00` or URL flags alone**: it verifies the `vnp_SecureHash` HMAC-SHA512 signature using `crypto.timingSafeEqual`, checks `vnp_TxnRef` against the `payments` table, and verifies `vnp_Amount` equals the server-computed booking amount × 100.

- **Endpoint**: `POST /api/payments/vnpay/return`
- **Permissions**: Customer role (`customer` — transaction/booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `vnp_TxnRef` (string, required): Unique transaction reference created by `POST /api/payments/deposit` or `POST /api/payments/remaining`.
  - `vnp_Amount` (string or integer, required): Payment amount in VNPay units (`amount * 100`).
  - `vnp_ResponseCode` (string, required): VNPay response code (`"00"` for success, other codes for failed/cancelled).
  - `vnp_SecureHash` (string, required): HMAC-SHA512 signature over sorted VNPay parameters.
  - Other `vnp_*` parameters returned by VNPay sandbox (included in signature verification).
- **Rules & PO Defaults (Q1, Q2, R4, R8)**:
  - **Signature / Amount Tampering (R8)**: Missing or invalid `vnp_SecureHash`, or mismatched `vnp_Amount`, is rejected with `400` (`BAD_REQUEST`). Unknown `vnp_TxnRef` returns `404`.
  - **Idempotency (R8)**: Duplicate submission of an already-processed `vnp_TxnRef` returns `200 OK` with `already_applied: true` and makes no changes to booking status, staff jobs, or reminders (never `500`).
  - **Failed / Cancelled Payment (Q1)**: When `vnp_ResponseCode !== "00"`, the transaction is marked `failed`, booking remains `Chờ cọc 30%`, and the response includes `retryable: true` and the reason.
  - **Deposit Success & Slot Recheck (R4, Q2)**: On valid `vnp_ResponseCode === "00"` for a deposit, the server runs R1 clash check inside a DB transaction. If the slot is free, booking transitions to `Đã đặt lịch`, staff jobs are assigned, and the appointment reminder is created (`reminderHoursBefore`, default 24h). If another booking claimed the slot in the meantime (Q2), the booking remains `Chờ cọc 30%` and the response explains the reason and suggests open slots.

### Success Example (200 OK)

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_SecureHash": "<valid-hmac-sha512>"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"already_applied": false, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "hasDeposit": true}}
```

### Idempotent Repeat Example (200 OK)

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"already_applied": true, "payment": {"transactionId": "tx-dep-1024", "bookingId": "GS-1024", "type": "deposit", "amount": 540000, "status": "paid"}, "booking": {"id": "GS-1024", "status": "Đã đặt lịch", "hasDeposit": true}}
```

### Tampered Signature or Amount Example (400 Bad Request)

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "tx-dep-1024", "vnp_Amount": "100000", "vnp_ResponseCode": "00", "vnp_SecureHash": "invalid"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid VNPay signature or amount", "fields": {"vnp_SecureHash": "Signature verification failed"}}}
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

- **2026-12-09** (Team — PA#4 Contract Alignment):
  - Added `POST /api/payments/vnpay/return` for PA#4 R4 & R8 (VNPay sandbox HMAC-SHA512 signature verification, amount & `txn_ref` matching, DB-level idempotent `already_applied: true`, Q1 failed/cancelled behavior, and Q2 slot-taken-in-meantime behavior).
  - Clarified that in PA#4, `POST /api/payments/deposit` and `POST /api/payments/remaining` return a signed VNPay sandbox `redirectUrl` (returning to `/thanh-toan/ket-qua`), replacing the PA#3 `/payment/test` mock route.
  - Note for fresh PA#4 seed: since PA#4 seed creates no initial bookings, running examples on `GS-1024` or `GS-1023` on a fresh seed starts with the prerequisite requests that create the conversation, proposal, and booking.
