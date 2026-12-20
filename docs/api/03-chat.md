# Customer Chat & Conversation Management API Contract (03-chat.md)

Specification of customer inquiry channels, real-time consultation messages, administrator schedule proposals, and customer proposal accept/decline workflows for the DUKStudio platform (serving Steps G3, G4, G5, and G6).

Conversation lifecycle rules: a conversation has at most one booking. A new booking request reuses the customer's latest conversation only when it is not `Hoàn thành` and has no booking; otherwise it creates a new conversation. An ordinary customer question joins the latest conversation even when it already has a booking. A customer message to a completed conversation (`Hoàn thành`) starts a new question-only conversation (`status: "Chưa trả lời"`, `request: null`), returning `201 Created` with `{"conversation": {...}}` while leaving the completed thread unchanged. Cancelling a linked booking does not change conversation status. A conversation becomes `Hoàn thành` automatically only when its linked booking is completed through `POST /api/gallery/:id/receive`.

---

## 1. List Studio Conversations (GET /api/conversations)

Retrieves all studio inquiries and conversations for consultation management. Conversations are organized across 4 operational status states: *Waiting for Studio* (`Chưa trả lời`), *Studio Answered* (`Đang tư vấn`), *Schedule Confirmed* (`Đã chốt lịch`), and *Done* (`Hoàn thành`).

- **Endpoint**: `GET /api/conversations`
- **Permissions**: Customer role (`customer`, returns only the caller's conversations) and Studio Admin role (`admin`, returns all studio conversations).
- **Required Header**: `Authorization: Bearer <token>`
- **Query Parameters**:
  - `status` (string, optional): Filter conversations by state (e.g. `Đã chốt lịch`, `Chưa trả lời`).

### Success Example (200 OK)

Admin Thảo lists all inquiries across the studio.

```http
GET /api/conversations
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"conversations":[{"id":"c-linh-06","customerId":"u-linh","status":"Đang tư vấn","bookingId":null,…},{"id":"c-customer2-01","customerId":"u-customer2","status":"Chưa trả lời","bookingId":null,…}]}
```

### Customer Access Example (200 OK)

Customer Linh lists only her own conversations, allowing `/chat` to load after direct navigation or refresh.

```http
GET /api/conversations
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"conversations": [{"id":"c-linh-06","customerId":"u-linh","status":"Đang tư vấn","bookingId":null,…}]}

```

### Access Denied Example (403 Forbidden)

Returned when a staff account attempts to list conversations.

```http
GET /api/conversations
Authorization: Bearer {{token:mai}}

```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Customer or Admin role required"}}
```

### Unauthenticated Example (401 Unauthorized)

Returned when the request lacks a valid Bearer token.

```http
GET /api/conversations

```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHORIZED", "message": "Missing or expired authentication token"}}
```

---

## 2. Retrieve Conversation Details (GET /api/conversations/:id)

Retrieves full message history, proposal status, and linked booking metadata for a specific conversation.

- **Endpoint**: `GET /api/conversations/:id`
- **Permissions**: Customer role (`customer` - conversation owner), Studio Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`

### Success Example — Customer Access (200 OK)

Customer Linh retrieves her existing conversation history.

```http
GET /api/conversations/c-linh-06
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"conversation":{"id":"c-linh-06","customerId":"u-linh","customerName":"Linh","status":"Đang tư vấn","lastMessageAt":"2026-10-23T06:05:00Z","bookingId":null,"messages":[{"id":"m-linh-06-01","sender":"customer","senderName":"Linh","text":"Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?","timestamp":"2026-10-23T06:00:00Z",…},{"id":"m-linh-06-02","sender":"admin","senderName":"DUKStudio","text":"Dạ studio sẽ kiểm tra giờ của Mai và Tuấn rồi báo lại chị nhé.","timestamp":"2026-10-23T06:05:00Z",…}],…}}
```

### Success Example — Admin Access (200 OK)

Admin Thảo inspects the customer conversation.

```http
GET /api/conversations/c-linh-06
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"conversation":{"id":"c-linh-06","customerId":"u-linh","customerName":"Linh","status":"Đang tư vấn","lastMessageAt":"2026-10-23T06:05:00Z","bookingId":null,"messages":[{"id":"m-linh-06-01","sender":"customer","senderName":"Linh","text":"Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?","timestamp":"2026-10-23T06:00:00Z",…},{"id":"m-linh-06-02","sender":"admin","senderName":"DUKStudio","text":"Dạ studio sẽ kiểm tra giờ của Mai và Tuấn rồi báo lại chị nhé.","timestamp":"2026-10-23T06:05:00Z",…}],…}}
```

### Conversation Not Found Example (404 Not Found)

```http
GET /api/conversations/c-999
Authorization: Bearer {{token:thao}}

```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Conversation c-999 not found"}}
```

### Access Denied Example (403 Forbidden)

Returned when an unassigned staff member or unauthorized user attempts to read another customer's conversation.

```http
GET /api/conversations/c-linh-06
Authorization: Bearer {{token:tuan}}

```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. You are not authorized to view this conversation"}}
```

---

## 3. Create Booking Inquiry (POST /api/conversations)

Initiates a new customer inquiry and consultation thread for a photography shoot (Step G3). Initial conversation status is set to *Waiting for Studio* (`Chưa trả lời`).

- **Endpoint**: `POST /api/conversations`
- **Permissions**: Customer role (`customer`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `packageId` (string, required): Desired service package identifier (e.g. `pkg-tn-premium`).
  - `preferredDate` (string, required): Preferred shoot date in `YYYY-MM-DD` format (e.g. `2026-10-24`).
  - `message` (string, required): Customer's inquiry or question text.
  - `preferredTime` (string, optional): Desired start timeslot (e.g. `09:00`).
  - `extras` (array of strings, optional): Extra identifiers to record for studio coordination; extras do not add to the package price.
  - `participantCount` (integer, required for a package priced per person): Number of participants; the booking total is calculated by the server.
  - `notes` (string, optional): Additional customer requirements.

### Success Example (201 Created)

On the fresh PA#4 seed, Linh's latest conversation is `c-linh-06` and has no booking, so this booking inquiry reuses that conversation instead of assuming older PA#3 threads exist.

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"packageId": "pkg-tn-premium", "preferredDate": "2026-10-24", "preferredTime": "09:00", "extras": ["ex-makeup"], "message": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "notes": "Cần hỗ trợ 1 bộ áo cử nhân"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"conversation":{"id":"c-linh-06","customerId":"u-linh","customerName":"Linh","status":"Chưa trả lời","lastMessageAt":"2026-10-23T06:06:00Z","bookingId":null,"request":{"packageId":"pkg-tn-premium","preferredDate":"2026-10-24","preferredTime":"09:00","extras":["ex-makeup"],"notes":"Cần hỗ trợ 1 bộ áo cử nhân","participantCount":null},"messages":[{"id":"m-linh-06-01","sender":"customer","senderName":"Linh","text":"Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?","timestamp":"2026-10-23T06:00:00Z"},{"id":"m-linh-06-02","sender":"admin","senderName":"DUKStudio","text":"Dạ studio sẽ kiểm tra giờ của Mai và Tuấn rồi báo lại chị nhé.","timestamp":"2026-10-23T06:05:00Z"},{"id":"m-linh-06-03","sender":"customer","senderName":"Linh","text":"Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?","timestamp":"2026-10-23T06:06:00Z"}]}}
```

### Combined Validation Error Example (400 Bad Request)

Returned when all required inquiry fields (`packageId`, `preferredDate`, `message`) are missing or empty.

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"packageId": "", "preferredDate": "", "message": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid conversation payload", "fields": {"packageId": "Package ID is required", "preferredDate": "Preferred shoot date is required", "message": "Inquiry message is required"}}}
```

### Individual Field Validation — Missing Package (400 Bad Request)

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"packageId": "", "preferredDate": "2026-10-24", "message": "Gói tốt nghiệp có makeup còn lịch không ạ?"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid conversation payload", "fields": {"packageId": "Package ID is required"}}}
```

### Individual Field Validation — Missing Preferred Date (400 Bad Request)

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"packageId": "pkg-tn-premium", "preferredDate": "", "message": "Gói tốt nghiệp có makeup còn lịch không ạ?"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid conversation payload", "fields": {"preferredDate": "Preferred shoot date is required"}}}
```

### Individual Field Validation — Missing Inquiry Message (400 Bad Request)

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"packageId": "pkg-tn-premium", "preferredDate": "2026-10-24", "message": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid conversation payload", "fields": {"message": "Inquiry message is required"}}}
```

### Access Denied Example (403 Forbidden)

Returned when non-customer accounts attempt to submit a customer inquiry.

```http
POST /api/conversations
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"packageId": "pkg-tn-premium", "preferredDate": "2026-10-24", "message": "Staff inquiry test"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Customer role required to initiate inquiry"}}
```

---

## 4. Send Message (POST /api/conversations/:id/messages)

Appends a new consultation message to an active conversation thread. When an admin replies, the conversation state advances to *Studio Answered* (`Đang tư vấn`).

- **Endpoint**: `POST /api/conversations/:id/messages`
- **Permissions**: Customer role (`customer` - conversation owner), Studio Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `text` (string, required): Content of the chat message.

### Success Example — Customer Message (201 Created)

Customer Linh sends a follow-up inquiry question to her seeded conversation `c-linh-06`.

```http
POST /api/conversations/c-linh-06/messages
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text":"Dạ em chọn ảnh trong thời hạn bao lâu ạ?"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"message":{"id":"m-06","sender":"customer","senderName":"Linh","text":"Dạ em chọn ảnh trong thời hạn bao lâu ạ?","timestamp":"2026-10-20T17:25:00Z"}}
```

### Success Example — Admin Reply (201 Created)

Admin Thảo sends an advisory response to the customer.

```http
POST /api/conversations/c-linh-06/messages
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"text":"Sau khi gửi ảnh xem trước, em có thể chọn tối đa 30 ảnh theo gói Premium nhé!"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"message":{"id":"m-07","sender":"admin","senderName":"DUKStudio","text":"Sau khi gửi ảnh xem trước, em có thể chọn tối đa 30 ảnh theo gói Premium nhé!","timestamp":"2026-10-20T17:26:00Z"}}
```

### Validation Error Example — Empty Message (400 Bad Request)

Returned when the message content is empty or omitted.

```http
POST /api/conversations/c-linh-06/messages
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid message payload", "fields": {"text": "Message text is required"}}}
```

### Conversation Not Found Example (404 Not Found)

```http
POST /api/conversations/c-999/messages
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Hello"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Conversation c-999 not found"}}
```

---

## 5. Propose Shoot Schedule (POST /api/conversations/:id/propose-time)

Admin posts a formal shoot timeslot proposal into the conversation thread (Steps G5, G6). Used when customer's requested slot clashes or requires scheduling adjustments.

- **Endpoint**: `POST /api/conversations/:id/propose-time`
- **Permissions**: Studio Admin role (`admin`).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `date` (string, required): Proposed shoot date in `YYYY-MM-DD` format (e.g. `2026-10-24`).
  - `makeup` (string or null, required when the conversation's package includes make-up): Makeup session timeslot (e.g. `13:00 - 14:00`). Packages without make-up (`makeup_minutes = 0`, such as `pkg-tn-co-ban`, `pkg-chan-dung`, and `pkg-ky-yeu`) accept `""` or `null` and store `makeup: null`.
  - `shoot` (string, required): Photography shoot timeslot (e.g. `14:00 - 16:00`).
  - `room` (string or null, required when the conversation's package uses a studio room): Designated studio room (e.g. `Phòng B`). Off-site packages without a room (`default_room_id IS NULL`, such as `pkg-ky-yeu`) accept `""` or `null` and store `room: null`.
  - `photographerId` (string, optional): Selected `photographer` staff ID from `POST /api/schedule/clash-check` (e.g. `u-tuan`); validated against `staff` and stored in `proposals.photographer_id` so `POST /api/bookings` copies the exact selected photographer.
  - `makeupStaffId` (string or null, optional): Selected `makeup` staff ID from `POST /api/schedule/clash-check` (e.g. `u-mai`); validated against `staff` when supplied and stored in `proposals.makeup_staff_id`.
  - `text` (string, optional): Explanatory message accompanying the proposal.

### Proposal Lifecycle & Active State

When an admin posts a proposal via `POST /api/conversations/:id/propose-time`, the newly submitted proposal supersedes any previous proposal on the conversation (including any previously `agreed` or `declined` proposal) and becomes the conversation's active proposal with status `pending`. The conversation status updates to *Studio Answered* (`Đang tư vấn`) awaiting the customer's response, and a new proposal message is appended to the message history. Proposing a new time on a conversation that is already `Hoàn thành` or already linked to a booking returns `409 Conflict`.

### Success Example (200 OK)

Admin Thảo submits the first proposal on Linh's seeded conversation `c-linh-06`, establishing its active proposal as `pending`.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "text": "Studio đề xuất điều chỉnh lịch chụp: makeup 13:00–14:00 (Mai) và chụp 14:00–16:00 (Tuấn, Phòng B) ngày 24/10 nhé!"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal": {"id": "prop-01", "date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}, "message": {"id": "m-03", "sender": "admin", "senderName": "DUKStudio", "text": "Studio đề xuất điều chỉnh lịch chụp: makeup 13:00–14:00 (Mai) và chụp 14:00–16:00 (Tuấn, Phòng B) ngày 24/10 nhé!", "timestamp": "2026-10-23T06:10:00Z", "proposal": {"id": "prop-01", "date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}}}
```

### Combined Validation Error Example (400 Bad Request)

Returned when mandatory schedule parameters (`date`, `makeup`, `shoot`, `room`) are empty or omitted.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "", "makeup": "", "shoot": "", "room": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal payload", "fields": {"date": "Shoot date is required", "makeup": "Makeup timeslot is required", "shoot": "Shoot timeslot is required", "room": "Studio room is required"}}}
```

### Individual Field Validation — Missing Date (400 Bad Request)

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal payload", "fields": {"date": "Shoot date is required"}}}
```

### Individual Field Validation — Missing Makeup Timeslot (400 Bad Request)

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "", "shoot": "14:00 - 16:00", "room": "Phòng B"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal payload", "fields": {"makeup": "Makeup timeslot is required"}}}
```

### Individual Field Validation — Missing Shoot Timeslot (400 Bad Request)

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "", "room": "Phòng B"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal payload", "fields": {"shoot": "Shoot timeslot is required"}}}
```

### Individual Field Validation — Missing Studio Room (400 Bad Request)

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal payload", "fields": {"room": "Studio room is required"}}}
```

### Access Denied Example (403 Forbidden)

Returned when a non-admin account attempts to propose a shoot schedule.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Admin role required"}}
```

### Conversation Not Found Example (404 Not Found)

```http
POST /api/conversations/c-999/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Conversation c-999 not found"}}
```

---

## 6. Respond to Time Proposal (POST /api/conversations/:id/respond-proposal)

Customer accepts or declines the studio's proposed shoot schedule (Step G6).
- If declined (`decline`), the active proposal status becomes `declined` and conversation status reverts to *Studio Answered* (`Đang tư vấn`) for scheduling adjustments.
- If accepted (`accept`), the active proposal status becomes `agreed` and conversation status transitions to *Schedule Confirmed* (`Đã chốt lịch`), unlocking confirmed booking creation (`POST /api/bookings`).

- **Endpoint**: `POST /api/conversations/:id/respond-proposal`
- **Permissions**: Customer role (`customer` - conversation owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `decision` (string, required): Customer decision, either `accept` or `decline`.
  - `proposalId` (string, required in PA#4): The `proposal.id` exposed on the proposal object returned by `POST /api/conversations/:id/propose-time` and inside `message.proposal.id` in `GET /api/conversations/:id` (matching `proposals.id` in the database). If the admin has since sent a newer proposal (marking the earlier proposal `replaced`) or that proposal is no longer `pending`, the server returns `409 CONFLICT` so a stale click never agrees to an unseen replacement slot (R2/Q3).
- **Frontend Handoff (Task 23 / T10)**: `CustomerChatPage.jsx` currently sends `{ decision }` only and must be updated to pass `proposalId: message.proposal.id` from the proposal message the customer clicked.

> [!NOTE]
> **Sequential execution and separate scenarios**:
> - The fresh seed provides `c-linh-06` and `c-customer2-01`, neither with an accepted proposal or booking. These examples use Linh's `c-linh-06` throughout.
> - The first proposal (`prop-01`) is accepted for the main flow. The stale-proposal check then creates and resolves distinct proposals (`prop-02`/`prop-03`); a separate pending proposal (`prop-04`) is declined before a final distinct proposal (`prop-05`) is accepted.
> Each proposal may be answered only once. A new proposal supersedes the previous proposal and becomes pending.

### Accept Proposal Example - PA2 Main Flow (200 OK)

Customer Linh accepts the 24/10 at 14:00 shoot proposal.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept", "proposalId": "prop-01"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status":"Đã chốt lịch","proposal":{"id":"prop-01","date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"agreed"},"message":{"id":"m-04","sender":"customer","senderName":"Linh","text":"D\u1ea1 em \u0111\u1ed3ng \u00fd l\u1ecbch 13:00 makeup v\u00e0 14:00 ch\u1ee5p \u1ea1!","timestamp":"2026-10-23T06:11:00Z"}}
```

### Stale Proposal Sequence Example (409 Conflict, then 200 OK on Latest)

After the main proposal is accepted, Admin posts a new proposal (`prop-02`), then supersedes it with `prop-03`. Clicking the stale proposal (`prop-02`) is refused with `409 Conflict`, while responding to the latest proposal (`prop-03`) succeeds (`200 OK`).

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-25", "makeup": "14:00 - 15:00", "shoot": "15:00 - 17:00", "room": "Phòng B", "text": "Studio đề xuất 25/10 15:00."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal": {"id": "prop-02", "date": "2026-10-25", "makeup": "14:00 - 15:00", "shoot": "15:00 - 17:00", "room": "Phòng B", "status": "pending"}, "message": {"id": "…", "sender": "admin", "senderName": "DUKStudio", "text": "Studio đề xuất 25/10 15:00.", "timestamp": "…", "proposal": {"id": "prop-02", "date": "2026-10-25", "makeup": "14:00 - 15:00", "shoot": "15:00 - 17:00", "room": "Phòng B", "status": "pending"}}}
```

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-25", "makeup": "15:00 - 16:00", "shoot": "16:00 - 18:00", "room": "Phòng B", "text": "Studio cập nhật đề xuất 25/10 16:00."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal": {"id": "prop-03", "date": "2026-10-25", "makeup": "15:00 - 16:00", "shoot": "16:00 - 18:00", "room": "Phòng B", "status": "pending"}, "message": {"id": "…", "sender": "admin", "senderName": "DUKStudio", "text": "Studio cập nhật đề xuất 25/10 16:00.", "timestamp": "…", "proposal": {"id": "prop-03", "date": "2026-10-25", "makeup": "15:00 - 16:00", "shoot": "16:00 - 18:00", "room": "Phòng B", "status": "pending"}}}
```

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept", "proposalId": "prop-02"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "This proposal is no longer the latest pending proposal"}}
```

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept", "proposalId": "prop-03"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status": "Đã chốt lịch", "proposal": {"id": "prop-03", "date": "2026-10-25", "makeup": "15:00 - 16:00", "shoot": "16:00 - 18:00", "room": "Phòng B", "status": "agreed"}, "message": {"id": "…", "sender": "customer", "senderName": "Linh", "text": "…", "timestamp": "…"}}
```

### Create Pending Proposal for Decline (200 OK)

The earlier proposal (`prop-03`) is already agreed. Admin posts a new proposal (`prop-04`), which becomes pending and can be declined independently.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-26", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "text": "Studio đề xuất lịch ngày 26/10."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal": {"id": "prop-04", "date": "2026-10-26", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}, "message": {"id": "…", "sender": "admin", "senderName": "DUKStudio", "text": "Studio đề xuất lịch ngày 26/10.", "timestamp": "…", "proposal": {"id": "prop-04", "date": "2026-10-26", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}}}
```

### Decline Proposal Example (200 OK)

Customer Linh declines the newly pending proposal `prop-04`.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "decline", "proposalId": "prop-04"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status": "Đang tư vấn", "proposal": {"id": "prop-04", "date": "2026-10-26", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "declined"}, "message": {"id": "…", "sender": "customer", "senderName": "Linh", "text": "Khung giờ này em bận mất rồi, studio còn giờ nào khác không ạ?", "timestamp": "…"}}
```

### Studio Proposes Alternative Slot (200 OK)

Following the decline, Admin posts a distinct proposal `prop-05` in the same seeded conversation.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "text": "Studio đề xuất lịch thay thế ngày 27/10."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal": {"id": "prop-05", "date": "2026-10-27", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}, "message": {"id": "…", "sender": "admin", "senderName": "DUKStudio", "text": "Studio đề xuất lịch thay thế ngày 27/10.", "timestamp": "…", "proposal": {"id": "prop-05", "date": "2026-10-27", "makeup": "13:00 - 14:00", "shoot": "14:00 - 16:00", "room": "Phòng B", "status": "pending"}}}
```

### Accept Revised Proposal Example (200 OK)

Customer Linh accepts the alternative pending proposal `prop-05`.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept", "proposalId": "prop-05"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"status":"Đã chốt lịch","proposal":{"id":"prop-05","date":"2026-10-27","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"agreed"},"message":{"id":"…","sender":"customer","senderName":"Linh","text":"Dạ em đồng ý lịch này ạ!","timestamp":"…"}}
```

### Create Pending Proposal for Validation Examples (200 OK)

After `prop-05` is accepted, Admin creates a separate active proposal `prop-06` as the target for the following validation requests. The invalid requests do not answer or mutate it.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-28","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","text":"Đề xuất để kiểm tra payload."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal":{"id":"prop-06","date":"2026-10-28","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"pending"},"message":{"id":"…","sender":"admin","senderName":"DUKStudio","text":"Đề xuất để kiểm tra payload.","timestamp":"…","proposal":{"id":"prop-06","date":"2026-10-28","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"pending"}}}
```

### Validation Error Example — Missing Proposal ID (400 Bad Request)

Returned when `proposalId` is omitted or empty.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal response", "fields": {"proposalId": "Proposal ID is required"}}}
```

### Validation Error Example — Missing Decision (400 Bad Request)

Returned when the decision field is empty or omitted.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "", "proposalId": "prop-06"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal response", "fields": {"decision": "Decision must be either 'accept' or 'decline'"}}}
```

### Validation Error Example — Invalid Decision Value (400 Bad Request)

Returned when the decision field contains an unsupported action.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "invalid_choice", "proposalId": "prop-06"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid proposal response", "fields": {"decision": "Decision must be either 'accept' or 'decline'"}}}
```

### Access Denied Example (403 Forbidden)

Returned when a non-customer or unauthorized account attempts to respond to the proposal.

```http
POST /api/conversations/c-linh-06/respond-proposal
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"decision": "accept"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Only the customer who owns this conversation can respond to the proposal"}}
```

### Conversation Not Found Example (404 Not Found)

```http
POST /api/conversations/c-999/respond-proposal
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"decision": "accept"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Conversation c-999 not found"}}
```

---

## Changes

- **2026-11-26** (Bích Diệp):
  - Initialized customer chat and conversation management API contract specification in `docs/api/03-chat.md` (Steps G3, G4, G5, G6).
  - Defined 6 core endpoints: `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/:id`, `POST /api/conversations/:id/messages`, `POST /api/conversations/:id/propose-time`, and `POST /api/conversations/:id/respond-proposal`.
  - Aligned permissions with the master endpoint table in `README.md` (`Customer/Admin` for listing, `Admin` for proposals, `Customer` for inquiries/responses, `Customer/Admin` for details/messages; removed unauthorized superadmin role mentions).
  - Standardized customer proposal decisions to `accept` and `decline` across request schemas, validation error responses, and state transitions (replacing `reject`).
  - Defined proposal lifecycle rules where a new admin proposal supersedes any previous proposal (including seeded `agreed` proposal) to become the active `pending` proposal.
  - Sequenced proposal examples so that customer declines proposal 1, admin proposes revised slot, and customer accepts revised slot, with every proposal answered exactly once.
  - Added independent HTTP 400 validation examples for `makeup` and `room` on `POST /api/conversations/:id/propose-time` alongside `date`, `shoot`, and combined invalid-fields examples.
  - Formatted strictly increasing timestamps (`17:25:00Z` through `17:30:00Z`) and sequential message IDs (`m-05` through `m-10`) across all `c-linh-06` message and proposal interactions.

- **2026-11-27**:
  - Aligned `GET /api/conversations` with `README.md`: customers receive only their own conversations, admins retain the studio-wide list, and staff receive `403`.
  - Added a Customer `200 OK` example for Linh so the contract demonstrates the data needed to load `/chat` directly or after refresh.
  - Aligned the main G3-G6 booking path with the PA2 example (Linh agrees to 24/10 at 14:00); retained decline and re-proposal coverage in the separate seeded c-linh-05 conversation.
  - Documented the optional `extras` request field as coordination data only; extras have no separate booking price and do not alter the package price.
  - Removed legacy price and unit fields from seeded extras so their stored data cannot imply that they add charges to bookings.
  - Renamed the English label for `Đã chốt lịch` to *Schedule Confirmed* to distinguish conversation state from the booking's deposit state.

- **2026-11-27** (mock edits, backfilled on 2026-11-30):
  - `mock/routes/chat.mjs` (commit `849e49c`): `GET /api/conversations` now allows the `customer` role and returns only that customer's own conversations. Reason: the contract already lists `Customer/Admin` for this endpoint, but the mock still returned `403` for customers.
  - `mock/data/seed.json` and `mock/data/store.mjs` (commit `115d086`): the seeded proposal status `accepted` became `agreed`, and `POST /api/bookings` accepts only `agreed`. Reason: `agreed` is the only accepted-state value defined in this contract.

- **2026-11-28** (mock edits, backfilled on 2026-11-30):
  - `mock/data/seed.json` (commit `71182b1`): the `c-linh-05` proposal now uses `date`, `makeup`, `shoot`, `room`, `status` instead of `makeupStart`/`makeupEnd`/`shootStart`/`shootEnd`/`roomId`. Reason: those are the only proposal fields this contract defines.
  - `mock/routes/chat.mjs` (commit `860e2e4`): `POST /api/conversations/:id/respond-proposal` copies `agreed`/`declined` to the latest proposal message when it is a separate object from the active proposal (seeded `c-linh-05`). Reason: `GET /api/conversations/:id` must show the same status as the active proposal.

- **2026-11-30** (Hạ Uyên): `mock/data/seed.json` — renamed the message time field `sentAt` to `timestamp` in `c-1002`, `c-1003` and `c-1004` (4 messages). Reason: this contract defines only `timestamp`; the mock reads only `timestamp`, so an admin reply on `c-1002` failed with `500 Invalid time value`.

- **2026-11-30** (Hạ Uyên): `mock/data/seed.json` — the `c-1003` proposal now uses `date`, `makeup`, `shoot`, `room`, `status` (`makeup` is `null` because the portrait package has no make-up) instead of `makeupStart`/`makeupEnd`/`shootStart`/`shootEnd`/`roomId`/`photographerId`. Reason: same as `c-linh-05` on 2026-11-28; the admin chat showed no room or shoot time because those names are not in this contract.

- **2026-12-09**:
  - Exposed `proposal.id` on proposal objects returned by `POST /api/conversations/:id/propose-time`, `GET /api/conversations/:id` (`message.proposal`), and `POST /api/conversations/:id/respond-proposal` (aligned with `proposals.id`), and bound `respond-proposal` to required `proposalId` (`400` when missing, `409` when stale/replaced), with Task 23 handoff for `CustomerChatPage.jsx`.
  - Note for fresh PA#4 seed: PA#4 seed creates one conversation for `linh` (`Đang tư vấn`, no accepted proposal yet) and one for `customer2`; examples referencing additional seeded threads (`c-linh-01`, `c-linh-05`, `c-1003`) start with the prerequisite requests that create and advance those conversations.

- **2026-12-10**:
  - Updated conversation list/detail/inquiry examples to match the actual PA#4 seed (`c-linh-06`, `c-customer2-01`) and made the inquiry reuse Linh's existing unbooked thread.
  - Reworked proposal examples around the fresh pending-state sequence: distinct `prop-01` through `prop-06`, stale refusal followed by acceptance of the current proposal, then a separate pending proposal for decline and a distinct alternative for acceptance. Validation examples use their own pending target. No example relies on `c-linh-05` or accepts/declines the same proposal twice.

- **2026-12-11**:
  - Completed the `prop-06` setup response with the standard `message` object returned by `propose-time`, keeping the pending proposal state used by the following validation requests.

- **2026-12-13** (Bích Diệp, PR #26 review alignment):
  - Clarified that a customer message sent to a completed (`Hoàn thành`) conversation starts a new question-only conversation (`status: "Chưa trả lời"`, `request: null`, `201 Created` returning `{"conversation": {...}}`) while leaving the completed thread unchanged.
  - Reconciled `POST /api/conversations/:id/propose-time` with `04-schedule.md` and `05-bookings.md`: `makeup` and `room` may be `""` or `null` when the conversation's package does not require make-up (`makeup_minutes = 0`) or a studio room (`default_room_id IS NULL`), while packages that require them (such as `pkg-tn-premium`) continue to reject empty values with `400`.
  - Added optional `photographerId` and `makeupStaffId` fields on `POST /api/conversations/:id/propose-time` (stored in `proposals.photographer_id` / `proposals.makeup_staff_id`) so selected staff carry from G5 clash check through G6 proposal acceptance to Task 15 booking creation, and documented `409 Conflict` when proposing on a booked or completed conversation.

- **2026-12-20** (Diệp):
  - Standardized sequential proposal IDs (`prop-01`, `prop-02`, ...) so executable `respond-proposal` examples work with the course's unmodified `contract-check.mjs` (which only substitutes `{{token:...}}` and not `{{proposal:...}}`) on a fresh PA#4 seed.
