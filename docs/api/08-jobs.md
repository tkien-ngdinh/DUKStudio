# Staff Jobs & Previews API Contract (08-jobs.md)

Specification of staff assignments, job lifecycle management, and watermarked preview photo uploads for the DUKStudio system (serving Step G8).

---

## 1. List Assigned Jobs (GET /api/staff/jobs)

Retrieves all shoot and service assignments allocated to the authenticated staff member (e.g. photographer Tuấn, makeup artist Mai).

- **Endpoint**: `GET /api/staff/jobs`
- **Permissions**: Staff role (`staff`).
- **Required Header**: `Authorization: Bearer <token>`

### Success Example (200 OK)

The fresh PA#4 seed has no bookings or jobs, so the initial staff list is empty.

```http
GET /api/staff/jobs
Authorization: Bearer {{token:tuan}}

```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"jobs":[]}
```

### Prerequisite for Job-State Walkthroughs (Non-Executable — Requires Signed Deposit Success)

The PA#4 seed creates no job rows. The requests below create `GS-1024` from the seeded Linh conversation, initiate its deposit, and then apply a valid signed VNPay success. Only then are the photographer and makeup jobs available. For these examples, the first photographer job is `job-101` (Tuấn, `GS-1024`) and the makeup job is `job-102` (Mai, `GS-1024`). The signed payment cannot be executed by the fresh-seed contract checker; the subsequent job-state examples are walkthrough steps.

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
POST /api/payments/vnpay/return
{"vnp_TxnRef":"tx-dep-1024","vnp_Amount":"54000000","vnp_ResponseCode":"00","vnp_TransactionStatus":"00","vnp_SecureHash":"<valid-sandbox-signature>"}
-> 200 OK
{"payment":{"transactionId":"tx-dep-1024","bookingId":"GS-1024","type":"deposit","amount":540000,"status":"paid"},"booking":{"id":"GS-1024","status":"Đã đặt lịch","paymentStatus":"Đã cọc 30%"}}
```

### Access Denied Example (403 Forbidden)

Returned when an unprivileged account (e.g., customer Linh) attempts to access the staff job dashboard.

```http
GET /api/staff/jobs
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. Staff role required"}}
```

---

## 2. Update Job Status (PATCH /api/staff/jobs/:id)

Updates the operational progress state of a specific assigned task (`Chưa bắt đầu`, `Đang làm`, `Hoàn thành`).

- **Endpoint**: `PATCH /api/staff/jobs/:id`
- **Permissions**: Staff role (`staff`), and only the staff member the job is assigned to (`403` otherwise).
- **Lifecycle Guards (`409 Conflict`)**:
  - Returns `409` if the booking is `Đã hủy` (`"Cannot update a job for a cancelled booking"`) or `Hoàn thành` (`"Cannot update a job for a completed booking"`).
  - Returns `409` if the remaining 70% balance is already paid (or pending reconciliation) and `status` is not `Hoàn thành` (`"Cannot revert a job after the remaining 70% balance has been paid"`).
  - `GET /api/staff/jobs` continues to return `Hoàn thành` jobs as read-only history with the existing JSON shape.
- **Required Header**: `Authorization: Bearer <token>`
- **Request Body**:
  - `status` (string, required): New status (`Chưa bắt đầu`, `Đang làm`, `Hoàn thành`).

### Success Walkthrough (200 OK)

```text
PATCH /api/staff/jobs/job-101
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"status": "Đang làm"}
```

```text
HTTP/1.1 200 OK
Content-Type: application/json

{"job": {"id": "job-101", "bookingId": "GS-1024", "status": "Đang làm", "updatedAt": "2026-10-24T14:05:00Z"}}
```

### Invalid Status Walkthrough (400 Bad Request)

```text
PATCH /api/staff/jobs/job-101
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"status": "invalid_status"}
```

```text
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid job status", "fields": {"status": "Status must be one of: Chưa bắt đầu, Đang làm, Hoàn thành"}}}
```

### Job Not Found Example (404 Not Found)

```http
PATCH /api/staff/jobs/job-999
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"status": "Hoàn thành"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Job job-999 not found"}}
```

### Job of Another Staff Member Walkthrough (403 Forbidden)

Returned when a staff member updates a job assigned to someone else (photographer Tuấn changing make-up artist Mai's job).

```text
PATCH /api/staff/jobs/job-102
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"status": "Hoàn thành"}
```

```text
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Access denied. This job is assigned to another staff member"}}
```

---

## 3. Upload Watermarked Preview Photos (POST /api/staff/jobs/:id/previews)

Uploads watermarked, low-resolution preview images to a booking session for customer review and selection (G8/G9 flow). Maximum file size is **5 MiB (`5242880` bytes)** (PA#4 S5). Permitted formats are **JPEG, PNG, and WebP**, verified by **magic bytes** (never by client filename or MIME header). Files are stored under a server-generated UUID filename (`crypto.randomUUID()` + extension from magic bytes) inside `UPLOAD_DIR` outside `server/src/`.

- **Endpoint**: `POST /api/staff/jobs/:id/previews`
- **Permissions**: Staff role (`staff`), and only the staff member the job is assigned to (`403` otherwise).
- **Job & Lifecycle Guards (`409 Conflict`, checked before reading/saving the file)**:
  - Returns `409` for non-photographer jobs such as `makeup` (`"Preview photos can only be uploaded for photography jobs"`).
  - Returns `409` if the booking is `Đã hủy` (`"Cannot upload previews for a cancelled booking"`) or `Hoàn thành` (`"Cannot upload previews for a completed booking"`).
  - Returns `409` if the remaining 70% balance is already paid or pending reconciliation (`"Cannot upload previews after the remaining 70% balance has been paid"`).
- **Effect**: The preview is also added to the `previews` list of the job's booking, so the customer sees it in the gallery (G9).
- **Required Header**: `Authorization: Bearer <token>`
- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `file` (binary, required): Image file (JPEG, PNG, or WebP, max `5242880` bytes).
- **Frontend Handoff (Task 23 / T10)**: `StaffJobsPage.jsx` must update its client-side picker from 10 MiB / JPEG+PNG to **5 MiB (`5242880` bytes)** and **JPEG/PNG/WebP**.

### Success Walkthrough — Exact Limit (201 Created)

Accepts files up to and including `5242880` bytes (5 MiB exact).

```text
curl -i http://localhost:3001/api/staff/jobs/job-101/previews \
  -H "Authorization: Bearer {{token:tuan}}" \
  -F "file=@{{file:preview-01.png:5242880B}};type=image/png"
```

```text
HTTP/1.1 201 Created
Content-Type: application/json

{"success": true, "preview": {"id": "prev-01", "jobId": "job-101", "filename": "d48d1d54-80ab-4e3a-98ad-3dcb07996e8b.png", "url": "/api/previews/prev-01", "size": 5242880, "uploadedAt": "2026-10-24T16:15:00Z"}}
```

### File Too Large Walkthrough — One Byte Over Limit (400 Bad Request)

Returned when the uploaded file exceeds `5242880` bytes (e.g., `5242881` bytes — one byte over 5 MiB). Consistently returns `400` in the standard `One Error Shape` and stores no file in `UPLOAD_DIR`.

```text
curl -i http://localhost:3001/api/staff/jobs/job-101/previews \
  -H "Authorization: Bearer {{token:tuan}}" \
  -F "file=@{{file:preview-over.png:5242881B}};type=image/png"
```

```text
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "File exceeds maximum size limit of 5MB", "fields": {"file": "File size must not exceed 5MB (5242880 bytes)"}}}
```

### Invalid File Format Walkthrough (400 Bad Request)

Returned when a non-image file or spoofed MIME/extension (e.g., an HTML file named `photo.jpg` sent as `image/jpeg`) fails magic-byte validation. The file is rejected and not saved to `UPLOAD_DIR`.

```text
curl -i http://localhost:3001/api/staff/jobs/job-101/previews \
  -H "Authorization: Bearer {{token:tuan}}" \
  -F "file=@{{file:document.pdf:100KB}};type=application/pdf"
```

```text
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "BAD_REQUEST", "message": "Invalid file format", "fields": {"file": "Only JPEG, PNG, and WebP image files are permitted"}}}
```

### Job Not Found Example (404 Not Found)

This refusal is runnable on a fresh seed; the nonexistent job is rejected before upload state is needed.

```sh
curl -i http://localhost:3001/api/staff/jobs/job-999/previews \
  -H "Authorization: Bearer {{token:tuan}}" \
  -F "file=@{{file:preview-01.png:2048B}};type=image/png"
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error":{"code":"NOT_FOUND","message":"Job job-999 not found"}}
```

---

## 4. Download Preview Photo (GET /api/previews/:id)

Serves a stored watermarked preview image only to authorized users (PA#4 S5: never served as static HTML).

- **Endpoint**: `GET /api/previews/:id`
- **Permissions**: Booking owner (`customer`), assigned job staff (`staff`), or Studio Admin (`admin`). Unauthenticated requests return `401`; unauthorized users (e.g., `customer2`, `staff3`) return `403` or `404`.
- **Required Header**: `Authorization: Bearer <token>` (Because `<img src>` does not send `Authorization`, `CustomerGalleryPage.jsx` in Task 23 / T10 must fetch preview URLs with the `Bearer` header and render object URLs.)
- **Response Headers**:
  - `Content-Type`: Image MIME type derived from magic bytes (`image/jpeg`, `image/png`, or `image/webp`).
  - `X-Content-Type-Options: nosniff`

### Preview Download Walkthrough (200 OK)

The response body streams the raw binary image bytes (empty in the `http` block below so JSON contract-checkers do not parse binary data as JSON).

```text
GET /api/previews/prev-01
Authorization: Bearer {{token:linh}}

```

```text
HTTP/1.1 200 OK
Content-Type: image/png
X-Content-Type-Options: nosniff

```

### Preview Not Found Example (404 Not Found)

```http
GET /api/previews/prev-missing
Authorization: Bearer {{token:linh}}

```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error":{"code":"NOT_FOUND","message":"Preview prev-missing not found"}}
```

---

## Changes

- **2026-11-24** (Trung Kiên):
  - Initialized staff jobs and preview photo upload contract specification in `docs/api/08-jobs.md`.
  - Added endpoints for job assignment listing (`GET /api/staff/jobs`), status update (`PATCH /api/staff/jobs/:id`), and preview photo upload (`POST /api/staff/jobs/:id/previews`) with multipart format checks and 10MB size limits.

- **2026-11-25** (Hạ Uyên, for Trung Kiên's review items):
  - Example values follow the mock data: GS-1023 is Linh's earlier shoot on 2026-10-17 (moved off 2026-10-24 so the 14:00 slot is free for GS-1024 in G5–G6), and `customerName` is the short name `Linh`.
  - `PATCH` and `POST …/previews` now answer `403` when the job belongs to another staff member; added an example.
  - An uploaded preview is also added to the booking's `previews`, so G9 shows what G8 uploaded. Preview ids are unique (`prev-01`, `prev-02`, …).

- **2026-11-27**:
  - Aligned the GS-1024 photographer job example with the PA2 booking schedule: 2026-10-24 at 14:00-16:00.
  - Changed the shared makeup, photography and retouching task status vocabulary to `Chưa bắt đầu`, `Đang làm`, and `Hoàn thành`; staff may update only their own job. Job status changes do not change booking status.

- **2026-12-01**:
  - Fixed the mock to validate the required multipart `file` part and report its byte size. The existing 10 MB limit applies to file bytes, so a file at the limit is accepted even when multipart framing makes the request larger.

- **2026-12-09**:
  - Updated `POST /api/staff/jobs/:id/previews` for PA#4 S5: exact `5242880`-byte (5 MiB) limit with both exact-limit (`5242880B` -> `201`) and one-byte-over (`5242881B` -> `400` in `One Error Shape`) examples, magic-byte validation for JPEG, PNG, and WebP (ignoring client filename/MIME), and server-generated UUID filenames in `UPLOAD_DIR` outside `server/src/`.
  - Added `GET /api/previews/:id` for authenticated preview download (`Content-Type` from magic bytes + `X-Content-Type-Options: nosniff`), accessible only to the booking customer, assigned staff, or admin, with empty body in the `http` example for `contract-check` compatibility and T10 frontend handoff notes.
  - Note for fresh PA#4 seed: since PA#4 seed creates no initial bookings/jobs, running the `job-101` / `GS-1023` examples on a fresh seed starts with the prerequisite requests that create the conversation, proposal, booking, and deposit.

- **2026-12-10**:
  - Updated the fresh-seed `GET /api/staff/jobs` response to `{"jobs":[]}` and moved job updates, upload limits/formats, and preview download to a clearly labeled walkthrough requiring the same-file booking setup and signed deposit success.

- **2026-12-31** (Trung Kiên, PA#6 Group B):
  - Documented `409 Conflict` guards on `PATCH /api/staff/jobs/:id` and `POST /api/staff/jobs/:id/previews` for `E1` (reject preview uploads on non-photographer jobs such as `makeup`), `#9` (block reverting job status or uploading previews after the remaining 70% balance is paid/pending reconciliation), and `E2` (block job status changes and preview uploads on `Đã hủy` / `Hoàn thành` bookings). Kept `GET /api/staff/jobs` response shape unchanged.
