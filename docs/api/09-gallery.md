# Photo Gallery & Delivery API Contract (09-gallery.md)

Specification of customer photo selection, retouching requests, and final deliverable receipt confirmation endpoints for the DUKStudio platform (serving Step G9).

---

## Preview Photo Data & Schema

Following the photo shoot session (Step G8), studio photographers upload watermarked, low-resolution preview images to the booking job. The customer reviews these preview assets in the gallery viewer to select frames for final high-resolution retouching.

Each preview photo object conforms to the following schema:
- `id` (string, required): Unique preview photo identifier (e.g. `prev-01`).
- `jobId` (string, required): Associated staff job identifier (e.g. `job-101`).
- `filename` (string, required): Server-generated UUID filename with an extension derived from magic bytes (e.g. `d48d1d54-80ab-4e3a-98ad-3dcb07996e8b.png`).
- `url` (string, required): Authenticated preview download endpoint URL (e.g. `/api/previews/prev-01`).
- `size` (integer, required): File size in bytes (e.g. `204800`).
- `uploadedAt` (string, required): ISO 8601 upload timestamp (e.g. `2026-10-24T16:15:00Z`).

The fresh PA#4 seed has no bookings or previews. The setup below creates Linh's first booking, `GS-1024`, with a 30-photo limit. A preview is added only after the signed-deposit job walkthrough.

## Fresh-Seed Booking Setup

These requests create `GS-1024` before the selection validation and ownership examples. No payment is needed to create a pending booking.

```http
POST /api/conversations/c-linh-06/propose-time
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","text":"Studio đề xuất makeup 13:00–14:00 và chụp 14:00–16:00."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"proposal":{"id":"prop-01","date":"2026-10-24","makeup":"13:00 - 14:00","shoot":"14:00 - 16:00","room":"Phòng B","status":"pending",…},…}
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

{"status":"Đã chốt lịch","proposal":{"id":"prop-01","status":"agreed",…},…}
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

{"booking":{"id":"GS-1024","conversationId":"c-linh-06","customerId":"u-linh","status":"Chờ cọc 30%","paymentStatus":"Chưa cọc","photoStatus":"Chưa có ảnh","maxSelect":30,…},…}
```

---

## 1. Submit Selected Photos for Retouching (POST /api/gallery/:id/select)

Submits the customer's chosen preview photo identifiers for retouching by the studio team (Step G9).

- **Endpoint**: `POST /api/gallery/:id/select`
- **Permissions**: Customer role (`customer` - booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Path Parameter**:
  - `:id`: Booking identifier (e.g. `GS-1024`).
- **Request Body**:
  - `photoIds` (array of strings, required): Array of selected preview photo IDs. Minimum 1 photo, maximum equal to the package edited-photo count (`maxSelect`); no package may allow more than 30 photos.
  - `notes` (string, optional): Customer retouching requests or styling instructions.

### Success Walkthrough (200 OK)

After the signed-deposit walkthrough below uploads `prev-01`, Linh can select it on `GS-1024`. Selection is saved and can be replaced until the remaining 70% is paid; booking status does not change.

```text
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"photoIds": ["prev-01"], "notes": "Chỉnh sáng da tự nhiên và làm mờ hậu cảnh"}
```

```text
HTTP/1.1 200 OK
Content-Type: application/json

{"success": true, "bookingId": "GS-1024", "selectedCount": 1, "selectedPhotos": ["prev-01"], "status": "Đã chọn ảnh", "submittedAt": "2026-10-24T17:00:00Z"}
```

### Preview Setup Walkthrough (Non-Executable — Requires Signed Deposit Success)

For the stateful success above, use the same-file `GS-1024` setup, initiate its deposit, and accept a valid signed VNPay success. Complete `job-101` as Tuấn and upload `prev-01` before sending the selection request.

```text
POST /api/payments/deposit
{"bookingId":"GS-1024","paymentMethod":"vnpay"}
-> 200 OK, transaction tx-dep-1024
POST /api/payments/vnpay/return
{"vnp_TxnRef":"tx-dep-1024","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_SecureHash":"<valid-sandbox-signature>"}
-> 200 OK
{"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}

PATCH /api/staff/jobs/job-101
Authorization: Bearer {{token:tuan}}
{"status":"Hoàn thành"}
-> 200 OK

POST /api/staff/jobs/job-101/previews
multipart/form-data: file={{file:preview-01.png:5242880B}}
-> 201 Created
{"preview":{"id":"prev-01","jobId":"job-101","size":5242880,"url":"/api/previews/prev-01"}}
```

### Combined / Missing Field Validation Example (400 Bad Request)

Returned when the required `photoIds` parameter is missing from the payload.

```http
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"notes": "Chỉnh da"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid selection payload", "fields": {"photoIds": "photoIds is required and must be an array"}}}
```

### Empty Photo Selection Validation Example (400 Bad Request)

Returned when `photoIds` is provided as an empty array (`[]`). At least 1 preview photo must be selected.

```http
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"photoIds": []}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid selection payload", "fields": {"photoIds": "At least 1 photo must be selected"}}}
```

### Photo Limit Exceeded Validation Example (400 Bad Request)

Returned when the selection exceeds the package-specific `maxSelect` limit (30 for `GS-1024`). The request below contains 31 photos to exceed that limit. Missing, empty, and over-limit checks run before resolving preview IDs, so these requests are runnable without an uploaded preview.

```http
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"photoIds": ["prev-01", "prev-02", "prev-03", "prev-04", "prev-05", "prev-06", "prev-07", "prev-08", "prev-09", "prev-10", "prev-11", "prev-12", "prev-13", "prev-14", "prev-15", "prev-16", "prev-17", "prev-18", "prev-19", "prev-20", "prev-21", "prev-22", "prev-23", "prev-24", "prev-25", "prev-26", "prev-27", "prev-28", "prev-29", "prev-30", "prev-31"]}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid selection payload", "fields": {"photoIds": "Maximum 30 photos can be selected for retouching"}}}
```

### Booking Not Found Example (404 Not Found)

```http
POST /api/gallery/GS-9999/select
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"photoIds": ["prev-01"]}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Booking GS-9999 not found"}}
```

### Access Denied Example (403 Forbidden)

Returned when an unprivileged account (e.g. photographer Tuấn) attempts to submit customer photo selections.

```http
POST /api/gallery/GS-1024/select
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"photoIds": ["prev-01"]}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Only the booking owner can select photos"}}
```

---

## 2. Confirm Photo Receipt (POST /api/gallery/:id/receive)

Finalizes deliverables delivery (Step G9). The customer clicks "Receive photos" to confirm access to retouched digital assets and mark the booking and its linked conversation to `Hoàn thành`.

- **Endpoint**: `POST /api/gallery/:id/receive`
- **Permissions**: Customer role (`customer` - booking owner).
- **Required Header**: `Authorization: Bearer <token>`
- **Path Parameter**:
  - `:id`: Booking identifier (e.g. `GS-1024`).
- **Request Body**: `{}` (empty JSON object as specified; no undocumented flags).

### Prerequisites & Completion Rules

To confirm photo receipt and complete the booking:
1. Retouching selections must have been submitted (`selectedPhotoIds` contains selected IDs).
2. The remaining 70% balance payment must have been settled successfully (`hasFinalPayment: true`).
3. The studio administrator must have attached the final downloadable archive link (`finalLink` is not null).

When all prerequisites are met, the successful operation transitions booking and its linked conversation status to `Hoàn thành`.

The success response below is a schema/walkthrough only: it requires the same-file booking setup, a signed deposit and remaining-payment success, a saved preview selection, and an admin-attached final link.

```json
{
  "success": true,
  "booking": {
    "id": "GS-1024",
    "status": "Hoàn thành",
    "hasDeposit": true,
    "hasFinalPayment": true,
    "completedAt": "2026-10-26T14:00:00Z",
    "finalLink": "https://drive.gradstudio.test/deliverables/GS-1024-final.zip"
  }
}
```

### Selection Required Conflict Example (409 Conflict)

The fresh-seed booking `GS-1024` has no selected photos. This runnable refusal demonstrates the first unmet receipt prerequisite; after selection, successful 70% payment and an attached final link are also required.

```http
POST /api/gallery/GS-1024/receive
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "At least one photo must be selected before confirming photo receipt"}}
```

### Booking Not Found Example (404 Not Found)

```http
POST /api/gallery/GS-9999/receive
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Booking GS-9999 not found"}}
```

### Access Denied Example (403 Forbidden)

Returned when a non-owner user attempts to confirm photo receipt.

```http
POST /api/gallery/GS-1024/receive
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Only the customer who owns this booking can confirm receipt"}}
```

---

## Changes

- **2026-11-26** (Bích Diệp):
  - Revised `docs/api/09-gallery.md` to ensure sequential state consistency and alignment with actual seed and earlier contract uploads.
  - Updated photo selection example to use `prev-01` (the single preview established by `08-jobs.md`), removing references to unestablished previews `prev-02` through `prev-05`.
  - Added explicit field-level HTTP 400 validation error examples for `photoIds`: missing field, empty selection (`photoIds: []`), and exceeding the 30-photo maximum limit.
  - Updated `POST /api/gallery/:id/receive` request body to `{}` without undocumented fields (`bypassPayment`).
  - Aligned the 409 Conflict response with current sequential state: because the remaining-balance gate correctly blocked payment in `06-payments.md`, the 409 example accurately reflects the unpaid remaining balance, avoiding contradictory unpaid-balance claims while documenting the success response shape and dependency blocker.
  - Marked the receive-success payload as a response schema rather than a runnable example until the detailed admin final-link contract and mock setup are available.

- **2026-11-27**:
  - Made photo selection limits package-specific, capped at 30 project-wide, and locked selection after successful 70% payment. Receiving photos now requires saved selections, paid remaining balance and an attached final link; success completes the booking and its linked conversation.
  - Updated the gallery contract to use the shared `selectedPhotoIds` and `finalLink` fields used by bookings and payments.
  - Clarified that the seeded package limit is 30 photos and the invalid request example submits 31.


### Selection Lock and Remaining-Balance Gate

The customer may replace the saved selection any number of times before the 70% payment succeeds, provided the selection count does not exceed the booking package's `maxSelect`. After successful payment, selection changes return `409 Conflict`. The 70% payment endpoint also requires the linked photographer job to be `Hoàn thành` and at least one saved selected photo. Selecting photos does not change booking status.

- **2026-12-09**:
  - Updated preview `url` format from `/uploads/...` to the authenticated endpoint `/api/previews/:id` (S5).
  - Note for fresh PA#4 seed: since PA#4 seed creates no initial bookings or previews, running the `GS-1023` / `prev-01` examples on a fresh seed starts with the prerequisite requests that create the booking, deposit, and uploaded preview.

- **2026-12-10**:
  - Added same-file fresh-seed setup for `GS-1024`; the runnable selection validation and ownership examples now target that real booking. Kept selection success and receipt flow in a signed-deposit/upload walkthrough because the seed has no jobs or previews.

- **2026-12-16** (Bích Diệp):
  - Updated the `c-linh-06` fresh-seed setup `respond-proposal` example to use `{{proposal:latest}}` so `tools/contract-check.mjs` forwards the server-generated `proposal.id` returned by `POST /api/conversations/c-linh-06/propose-time`.

- **2026-12-20** (Diệp):
  - Restored `"proposalId":"prop-01"` in the fresh-seed setup example to match deterministic sequential proposal IDs (`prop-01`, `prop-02`, ...) so this file runs standalone with the course's unmodified `contract-check.mjs`.
