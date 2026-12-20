# Bookings API Contract (05-bookings.md)

Specification of booking creation from an agreed chat proposal, booking lists and details, rescheduling (with the clash check of `04-schedule.md`), cancellation and the final photo link (serving Steps G6, G7 and G10).

---

## 0. Booking Object

Every endpoint in this file answers with this object (or a list of it).

| Field | Type | Notes |
|---|---|---|
| `id` | string | `GS-<number>`. A new booking takes the highest existing number + 1. |
| `conversationId` | string or null | The chat the booking was created from; `null` for bookings made outside the chat. |
| `customerId`, `customerName` | string | `customerName` is the short name (`Linh`). |
| `serviceId`, `serviceName`, `packageId`, `packageName` | string | From the catalog (`02-catalog.md`). |
| `extras` | array | `{id, name}` coordination notes; extras do not add to package price. |
| `date` | string | Shoot day, `YYYY-MM-DD`. |
| `makeup` | object or null | `{start, end, staffId, staffName}`; `null` when the package has no make-up. |
| `shoot` | object | `{start, end, staffId, staffName, roomId, roomName}`. |
| `price` | object | `{total, deposit, remaining}` in whole đồng (deposit 30%, remaining 70%). |
| `status` | string | One of `Chờ cọc 30%`, `Đã đặt lịch`, `Hoàn thành`, `Đã hủy`. |
| `paymentStatus` | string | One of `Chưa cọc`, `Đã cọc 30%`, `Đã thanh toán đủ`. |
| `photoStatus` | string | One of `Chưa có ảnh`, `Chờ chọn ảnh`, `Đã chọn ảnh`, `Đã có link ảnh cuối`, `Đã nhận ảnh`. |
| `maxSelect` | number | How many photos the customer may choose for retouching. |
| `previews` | array | `{id, url, alt}` watermarked previews (added by `08-jobs.md` uploads). |
| `selectedPhotoIds` | array | Preview ids chosen in G9 (`09-gallery.md`). |
| `finalLink` | string or null | `null` until the admin adds it in G10. |
| `cancelReason` | string or null | `null` unless `status` is `Đã hủy`. |
| `createdAt` | string | ISO 8601 UTC. |

**List items** (`GET /api/bookings`) carry every standard field except `previews` and `selectedPhotoIds`, plus any conditional payment lifecycle fields described below; the full object comes from `GET /api/bookings/:id`.

### Payment Lifecycle Fields (PA#4)

The following fields are conditional and do not change the existing booking `status` or `paymentStatus` values:

| Field | Visibility and meaning |
|---|---|
| `activePayment` | Returned to the booking's customer in list and detail responses only while a deposit or remaining-payment transaction is `pending`, the stage is still unsettled, and the payment clock is before `expiresAt`. Shape: `{transactionId, type, amount, paymentMethod, expiresAt, redirectUrl}`. The customer can use its existing `redirectUrl` to continue checkout; it is omitted once the transaction fails, expires, or is processed. Admins and staff do not receive this field. |
| `unappliedDeposit` | Returned to the booking's customer and Admin while a verified deposit is `paid_unapplied` because its slot was taken. Shape: `{transactionId, amount, receivedAt}`. It is not included in `price`, `paymentStatus` remains `Chưa cọc`, and the customer must not be offered another deposit checkout while this field is present. |
| `latePayments` | Returned only in the Admin's `GET /api/bookings/:id` detail response when a verified payment was received after its gateway deadline. Each item has `{transactionId, type, amount, receivedAt, status: "received_late"}`. The Admin UI displays `Đã nhận sau hạn: {amount}đ — hoàn tiền ngoài hệ thống`. The Admin booking list may omit this field. |
| `reconciliationPayments` | Returned only in the Admin's `GET /api/bookings/:id` detail response for `captured_extra` or `reconciliation_pending` outcomes. Each item has `{transactionId, type, amount, receivedAt, observedAt, status}`. `receivedAt` is the provider's signed payment timestamp and is `null` when the provider did not supply a valid timestamp; `observedAt` is when the server received the verified return, in ISO 8601 UTC. Neither timestamp changes `price`, `paymentStatus`, slot, jobs or reminders. |

For an unresolved `unappliedDeposit`, the customer-facing booking still shows `Chờ cọc 30%` and the message `Đã nhận cọc {amount}đ nhưng lịch vừa bị trùng, studio sẽ liên hệ đổi giờ`. Hide the deposit-payment action until Admin recovery succeeds. A successful recovery removes `unappliedDeposit` and applies the deposit; a conflicting reschedule preserves it.

`activePayment` is how a customer returns to an unexpired checkout without creating another transaction. Closing a tab or losing network connectivity does not mark the transaction failed. The payment initiation and VNPay return rules, including expiry and late-payment handling, are specified in `06-payments.md`.

---

## 1. Create Booking (POST /api/bookings)

Creates a booking from a conversation whose latest proposal the customer has accepted. The date, times, staff and room are copied from that accepted proposal; the package, extras and price from the conversation's request. A new booking starts at `Chờ cọc 30%` / `Chưa cọc` / `Chưa có ảnh`. The slot is not held until the deposit succeeds (`06-payments.md`).

For packages priced per person, the inquiry includes `participantCount`; the server calculates `price.total = package.price × participantCount`, then calculates the 30% deposit and 70% remainder. Other packages use the fixed package price. Extras are stored for coordination and do not change the price.

- **Endpoint**: `POST /api/bookings`
- **Permissions**: Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `conversationId` (string, required): The conversation to book from.
- **Effect**: The conversation gets `bookingId` and a system message. Staff jobs and the appointment reminder are created only after the deposit succeeds (`06-payments.md`).
- **Errors**: `409 CONFLICT` when the conversation has no accepted proposal (the **Tạo booking** button stays disabled in the UI for the same reason) or already has a booking; `404 NOT_FOUND` for an unknown conversation.

### Proposal Not Accepted Example (409 Conflict)

On a fresh PA#4 seed, `c-linh-06` is in `Đang tư vấn` and has no accepted proposal yet.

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

### Prerequisite Setup on Fresh PA#4 Seed (Propose & Accept on `c-linh-06`)

Admin proposes 24/10 (makeup 13:00–14:00, shoot 14:00–16:00) on `c-linh-06`, and Linh accepts that proposal before `POST /api/bookings` creates `GS-1024`.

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

### Success Example (201 Created)

Now `c-linh-06` has Linh's accepted proposal for 24/10 (makeup 13:00–14:00, shoot 14:00–16:00), and `POST /api/bookings` creates `GS-1024`.

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId":"c-linh-06"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-10-24","makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"previews":[],"selectedPhotoIds":[],"finalLink":null,"cancelReason":null,"createdAt":"2026-10-21T09:02:00Z"}}
```

### Missing Conversation Example (400 Bad Request)

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":{"code":"BAD_REQUEST","message":"Invalid booking payload","fields":{"conversationId":"Conversation id is required"}}}
```

### Access Denied Example (403 Forbidden)

```http
POST /api/bookings
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"conversationId":"c-linh-06"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error":{"code":"FORBIDDEN","message":"Access denied. Admin role required"}}
```

---

## 2. List Bookings (GET /api/bookings)

A customer gets only their own bookings (G7, `/my-bookings`); an admin gets every studio booking (G10, `/admin/bookings`). Sorted by `id`.

- **Endpoint**: `GET /api/bookings`
- **Permissions**: Customer (own only), Admin (all).
- **Required Header**: `Authorization: Bearer <token>`

### Customer Example (200 OK)

```http
GET /api/bookings
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"bookings":[{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-10-24","makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"finalLink":null,"cancelReason":null,"createdAt":"2026-10-21T09:02:00Z"}]}
```

### Admin Example (200 OK)

```http
GET /api/bookings
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"bookings":[{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-10-24","makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"finalLink":null,"cancelReason":null,"createdAt":"2026-10-21T09:02:00Z"}]}
```

---

## 3. Booking Details (GET /api/bookings/:id)

Returns the full booking object, including `previews` and `selectedPhotoIds`.

- **Endpoint**: `GET /api/bookings/:id`
- **Permissions**: Customer who owns the booking, Admin, or Staff assigned to it (`makeup.staffId` or `shoot.staffId`). Anyone else gets `403`.
- **Required Header**: `Authorization: Bearer <token>`

### Success Example (200 OK)

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-10-24","makeup":{"start":"13:00","end":"14:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"14:00","end":"16:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"previews":[],"selectedPhotoIds":[],"finalLink":null,"cancelReason":null,"createdAt":"2026-10-21T09:02:00Z"}}
```

### Another Customer's Booking Example (403 Forbidden)

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:customer2}}

```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error":{"code":"FORBIDDEN","message":"Access denied. This booking belongs to another customer"}}
```

### Booking Not Found Example (404 Not Found)

```http
GET /api/bookings/GS-9999
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error":{"code":"NOT_FOUND","message":"Booking GS-9999 not found"}}
```

---

## 4. Reschedule or Cancel (PATCH /api/bookings/:id)

The body is one of two shapes:

- **Reschedule** `{date, time}`: `time` is the new shoot start. The server runs the same clash check as `POST /api/schedule/clash-check` (`04-schedule.md`) with the booking's own package, staff and room, ignoring the booking's own busy blocks. On a clash it answers `409 CONFLICT` with the clash explanation as `error.message`, and nothing changes.
  - For a normal reschedule, `date`, `makeup` and `shoot` move; an already-paid booking keeps its status and deposit, its existing jobs move, its reminder is recalculated once from the earliest new appointment milestone, and the studio notifies the customer in the linked chat (Q4).
  - For Q2 recovery of a `paid_unapplied` deposit, a clash preserves the original booking and payment state with no side effects. A successful reschedule atomically reserves the new slot, applies the existing deposit, transitions the booking to `Đã đặt lịch` / `Đã cọc 30%`, creates its jobs and reminder exactly once, and sends the agreed chat notification. Replaying the same VNPay result after recovery returns `already_applied: true` and the current resolved booking/payment state; it does not repeat those side effects.
- **Cancel** `{status: "Đã hủy", cancelReason}`: `cancelReason` is required. The booking keeps its other fields.

- **Endpoint**: `PATCH /api/bookings/:id`
- **Permissions**: Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `date` (string, `YYYY-MM-DD`) and `time` (string, `HH:MM`): both required to reschedule.
  - `status` (string, only `Đã hủy`) and `cancelReason` (string, required with `status`): to cancel.

### Reschedule Clash Example (409 Conflict)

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

### Reschedule Success Example (200 OK)

The unpaid `GS-1024` booking moves from 24/10 14:00 to 01/11 10:00. Tuấn, Mai and Phòng B are free then; because the deposit is still unpaid, its status remains `Chờ cọc 30%` and it has no jobs or reminder to move.

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-11-01","time":"10:00"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-11-01","makeup":{"start":"09:00","end":"10:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"10:00","end":"12:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"previews":[],"selectedPhotoIds":[],"finalLink":null,"cancelReason":null,"createdAt":"2026-10-21T09:02:00Z"}}
```

### Invalid Date Example (400 Bad Request)

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"24/10/2026","time":"14:00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":{"code":"BAD_REQUEST","message":"Invalid booking update","fields":{"date":"Date must be in format YYYY-MM-DD"}}}
```

---

## 5. Attach Final Link (POST /api/bookings/:id/final-link)

Attaches the downloadable archive of the retouched photos (G10). The studio can only retouch after the customer has chosen photos (G9), so the link is accepted only when `photoStatus` is `Đã chọn ảnh`. Afterwards the customer can press **Nhận ảnh** (`09-gallery.md`).

- **Endpoint**: `POST /api/bookings/:id/final-link`
- **Permissions**: Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `url` (string, required): An absolute `http` or `https` URL.
- **Effect**: Sets `finalLink` and `photoStatus` `Đã có link ảnh cuối`.
- **Errors**: `400 BAD_REQUEST` for a missing or invalid `url` (checked first); `409 CONFLICT` when `photoStatus` is anything other than `Đã chọn ảnh`.
- **Response**: `{booking: {id, status, paymentStatus, photoStatus, finalLink}}` (only the changed part; reload the details for the rest).

### Not Ready Example (409 Conflict)

GS-1024 has no previews yet, so the customer has not chosen photos (`photoStatus` `Chưa có ảnh`).

```http
POST /api/bookings/GS-1024/final-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"url":"https://files.gradstudio.test/final/GS-1024.zip"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error":{"code":"CONFLICT","message":"Cannot add the final link: the customer has not chosen photos yet"}}
```

### Success Walkthrough (Non-Executable — Requires Paid Deposit and Photo Selection)

The fresh seed has no booking with previews. After the `GS-1024` setup, a valid signed deposit success must first create its staff jobs and reminder; then Tuấn completes the photographer job, uploads at least one preview, and Linh selects that preview. The final-link success is therefore a walkthrough, not a fresh-seed contract-check request.

```text
POST /api/bookings/GS-1024/final-link
Authorization: Bearer {{token:thao}}
{"url":"https://files.gradstudio.test/final/GS-1024.zip"}
-> 200 OK
{"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%","photoStatus":"Đã có link ảnh cuối","finalLink":"https://files.gradstudio.test/final/GS-1024.zip"}}
```

### Invalid URL Example (400 Bad Request)

```http
POST /api/bookings/GS-1024/final-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"url":"anh-cuoi-GS-1024"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":{"code":"BAD_REQUEST","message":"Invalid final link","fields":{"url":"Final link must be a valid http or https URL"}}}
```

### Q2 Paid-Deposit Recovery Walkthrough (Non-Executable — Requires Signed VNPay Results)

Run this signed scenario from a fresh-seed reset, separate from the runnable PATCH examples above. The first setup in this file creates `GS-1024`; create the competing booking with these same-file requests:

```text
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
{"bookingId":"GS-1024","paymentMethod":"vnpay"}
-> 200 OK, transaction tx-dep-1024
POST /api/payments/deposit
{"bookingId":"GS-1025","paymentMethod":"vnpay"}
-> 200 OK, transaction tx-dep-1025

# Signed VNPay result for GS-1024 succeeds first and reserves 2026-10-24 14:00.
# The signed result for GS-1025 then records paid_unapplied:
POST /api/payments/vnpay/return (signed for tx-dep-1025)
-> 200 OK
{"already_applied":false,"slot_conflict":true,"payment":{"transactionId":"tx-dep-1025","bookingId":"GS-1025","type":"deposit","amount":540000,"status":"paid_unapplied"},"booking":{"id":"GS-1025","status":"Chờ cọc 30%","paymentStatus":"Chưa cọc"}}

# A second clash preserves the original schedule and paid_unapplied state:
PATCH /api/bookings/GS-1025
{"date":"2026-10-24","time":"09:00"}
-> 409 Conflict
{"error":{"code":"CONFLICT","message":"09:00 bị trùng vì Mai bận 08:00–12:00, mà gói Premium cần trang điểm 08:00–09:00."}}
# No booking/payment/job/reminder/chat state changes.

# Recovery to a free slot atomically applies the existing payment:
PATCH /api/bookings/GS-1025
{"date":"2026-10-25","time":"14:00"}
-> 200 OK
{"booking":{"id":"GS-1025","date":"2026-10-25","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
# Create GS-1025's jobs and reminder once; notify Linh in c-linh-07 once.

# Replay the original signed result after recovery:
POST /api/payments/vnpay/return (same signed tx-dep-1025)
-> 200 OK
{"already_applied":true,"payment":{"transactionId":"tx-dep-1025","bookingId":"GS-1025","type":"deposit","amount":540000,"status":"paid"},"booking":{"id":"GS-1025","date":"2026-10-25","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
```

### Cancel Example (200 OK)

This final stateful example cancels the `GS-1024` booking after the preceding normal reschedule example moved it to 01/11 at 10:00.

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"status":"Đã hủy","cancelReason":"Khách báo bận việc gia đình, xin huỷ lịch chụp."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","customerName":"Linh","serviceId":"svc-tot-nghiep","serviceName":"Chụp tốt nghiệp","packageId":"pkg-tn-premium","packageName":"Gói Tốt nghiệp Premium","extras":[{"id":"ex-makeup","name":"Trang điểm"}],"date":"2026-11-01","makeup":{"start":"09:00","end":"10:00","staffId":"u-mai","staffName":"Mai"},"shoot":{"start":"10:00","end":"12:00","staffId":"u-tuan","staffName":"Tuấn","roomId":"room-b","roomName":"Phòng B"},"price":{"total":1800000,"deposit":540000,"remaining":1260000},"status":"Đã hủy","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,"previews":[],"selectedPhotoIds":[],"finalLink":null,"cancelReason":"Khách báo bận việc gia đình, xin huỷ lịch chụp.","createdAt":"2026-10-21T09:02:00Z"}}
```

---

## Changes

- **2026-11-25** (Hạ Uyên):
  - Initialized the bookings contract in `docs/api/05-bookings.md`: booking object, `POST /api/bookings`, `GET /api/bookings`, `GET /api/bookings/:id`, `PATCH /api/bookings/:id`, `POST /api/bookings/:id/final-link`.
  - Status words follow the team's mock data plan: `status`, `paymentStatus` and `photoStatus` are separate fields.
  - Examples follow the plan's order and assume `03-chat.md` runs first and leaves c-linh-06 with Linh's accepted 24/10 at 14:00 proposal; GS-1024 is created here and GS-1020 is rescheduled, then cancelled.
  - List items leave out `previews` and `selectedPhotoIds` (GS-1023 alone has 40 previews); `POST …/final-link` answers only the changed fields.
  - `POST …/final-link` is accepted only at `photoStatus` `Đã chọn ảnh` (the studio retouches the chosen photos), instead of the plan's "deposit paid and previews exist". The success example uses a new seed booking GS-1021 (Lê Bảo Nhi, already at `Đã chọn ảnh`), so GS-1023 stays free for Linh's live G9–G10 walk. The admin list now has seven bookings.

- **2026-11-27**:
  - Updated the successful booking example to consume the accepted proposal from `c-linh-06` and use the next server-generated booking ID, GS-1024; `c-linh-05` is a separate older pending thread used for decline and re-proposal examples.
  - Kept cancellation and rescheduling examples in the contract-check execution order and aligned them with the seeded eligible booking state. Rescheduling updates all related staff jobs and recalculates the schedule reminder.

- **2026-12-09**:
  - Recorded PO default Q4 in the normative `PATCH /api/bookings/:id` specification: when Admin reschedules an already-booked appointment, the server runs R1 clash check at the new slot, keeps the paid deposit unchanged, and notifies the customer in chat (no additional deposit required).
  - Added fresh PA#4 seed prerequisite setup requests (`propose-time` + `respond-proposal` on `c-linh-06`) before `POST /api/bookings` so `GS-1024` is created from a clean PA#4 seed; examples referencing `GS-1023`, `GS-1021`, or `GS-1020` start with the prerequisite requests that create and advance those bookings.

- **2026-12-10**:
  - Updated booking reads, ownership refusal, reschedule and cancellation examples to use the locally created `GS-1024`; the admin/customer lists now show only data present after this file's setup.
  - Clarified that jobs/reminders are created after deposit success, and documented Q2 recovery in both directions: failed reschedules preserve `paid_unapplied`; successful recovery applies the existing deposit, creates downstream state once, notifies chat, and returns the resolved state on VNPay replay.
  - Moved final-link success and Q2 signed-payment transitions to non-executable walkthroughs because the PA#4 seed has no paid bookings or previews.

- **2026-12-11**:
  - Added conditional booking response fields for resuming an unexpired payment, displaying a Q2 deposit that is paid but unapplied, and showing late-received payments in Admin booking details. The existing booking status and payment-status values remain unchanged.

- **2026-12-12**:
  - Added Admin-only reconciliation records for unresolved captures and additional valid captures. Hid `activePayment` once a deposit or remaining stage is settled or held, independently of any replacement checkout row that remains pending.
  - Defined `receivedAt` as nullable provider payment time and `observedAt` as the server's UTC receipt time for reconciliation records.

- **2026-12-14** (Diệp):
  - Updated the `c-linh-06` booking setup `respond-proposal` example to use `{{proposal:latest}}` so `tools/contract-check.mjs` forwards the server-generated `proposal.id` returned by `POST /api/conversations/c-linh-06/propose-time`.

- **2026-12-20** (Diệp):
  - Restored `"proposalId":"prop-01"` in the fresh-seed setup example to match deterministic sequential proposal IDs (`prop-01`, `prop-02`, ...) so this file runs standalone with the course's unmodified `contract-check.mjs`.
