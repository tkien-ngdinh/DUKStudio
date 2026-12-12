# Reminders API Contract (07-reminders.md)

Specification of customer appointment notification and reminder endpoints for the DUKStudio platform (serving Step G7). Automated reminders are scheduled according to system configuration (e.g. 24 hours prior to the earliest appointment milestone) and dispatched via email and in-app notifications.

---

## 1. List Customer Reminders (GET /api/reminders)

Retrieves all upcoming and dispatched appointment reminders for the authenticated customer. Each reminder item includes its scheduled delivery time, dispatch channel, system delivery status, and a human-readable status label.

- **Endpoint**: `GET /api/reminders`
- **Permissions**: Customer role (`customer`).
- **Required Header**: `Authorization: Bearer <token>`

### Fresh-Seed Success Example — No Reminders Yet (200 OK)

The PA#4 seed has no bookings or reminders, so Linh starts with an empty list. A reminder is created only after a deposit succeeds; reminders are recalculated from the earliest appointment milestone when an Admin reschedules, and canceled bookings have no customer-visible reminders.

```http
GET /api/reminders
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"reminders":[]}
```

### Active Reminder Walkthrough (Non-Executable — Requires Signed Deposit Success)

After the same file's booking setup creates `GS-1024`, a valid signed deposit success creates exactly one appointment reminder 24 hours before the earliest milestone (makeup at 13:00 on 24/10). The signed gateway result is not a runnable contract-check request.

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
-> 200 OK, creates one appointment reminder

GET /api/reminders
Authorization: Bearer {{token:linh}}
-> 200 OK
{"reminders":[{"id":"rem-1024-1","bookingId":"GS-1024","customerId":"u-linh","title":"Nhắc lịch chụp ngày 24/10","sendAt":"2026-10-23T12:00:00Z","channels":["E-mail","Trong ứng dụng"],"emailStatus":"Chờ gửi"}]}
```

### Empty Mode Behavior (MOCK_MODE=empty)

Under testing mode `MOCK_MODE=empty`, the mock server returns `{"reminders":[]}` to verify client-side empty-state rendering:

```json
{
  "reminders": []
}
```

### Access Denied Example (403 Forbidden)

Returned when a non-customer account (e.g. photographer Tuấn) attempts to access customer reminder notifications.

```http
GET /api/reminders
Authorization: Bearer {{token:tuan}}

```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Customer role required"}}
```

### Unauthenticated Example (401 Unauthorized)

Returned when the request lacks a valid Bearer authentication token.

```http
GET /api/reminders

```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHORIZED", "message": "Missing or expired authentication token"}}
```

---

## Changes

- **2026-11-26** (Bích Diệp):
  - Revised `docs/api/07-reminders.md` to prevent sequential state conflict during automated contract checks.
  - Retained the normal-mode success example with all required reminder fields (`scheduledAt`, `channel`, `deliveryStatus`, and standardized English label `Sent`).
  - Documented `MOCK_MODE=empty` response behavior in JSON specification prose rather than an incompatible sequential HTTP request against normal-mode server state.

- **2026-11-27**:
  - Specified that reminders for cancelled bookings are excluded, matching the mock and PO cancellation rule that cancelled bookings receive no schedule reminders.

- **2026-12-09**:
  - Note for fresh PA#4 seed: since PA#4 seed creates no initial bookings or reminders, running `GET /api/reminders` examples on a fresh seed starts with the prerequisite requests that create a booking and complete its deposit payment (R4).

- **2026-12-10**:
  - Updated the runnable success response to match the fresh PA#4 seed (`{"reminders":[]}`); moved the active-reminder state into a same-file signed-deposit walkthrough using the first generated booking, GS-1024.
