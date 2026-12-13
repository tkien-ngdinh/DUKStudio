# DUKStudio API Contract Documentation

Complete API specification for the **DUKStudio** (GradStudio) platform, supporting project milestones **PA#3** (React Front-end + Mock API) and **PA#4** (Express Back-end).

---

## 1. General Information

- **Base Path**: `/api` (All front-end requests use relative URLs `/api/...`).
- **Data Format**: `application/json` (for both request and response payloads, except multipart file uploads).
- **Encoding**: `UTF-8`.

---

## 2. Authentication & Authorization

The system utilizes token-based authentication via HTTP request headers:
```http
Authorization: Bearer <token>
```

In contract documentation and automated test suites (`contract-check`), token variables follow the established convention:
```http
Authorization: Bearer {{token:<account_name>}}
```
Where `<account_name>` corresponds to the identifier defined in the **Demo Accounts** table:
- `linh`: Customer — `linh@gradstudio.test`
- `customer2`: Customer — `customer2@gradstudio.test` (PA#4 ownership/S4 test account)
- `thao`: Studio Admin — `thao@gradstudio.test`
- `mai`: Makeup Staff — `mai@gradstudio.test`
- `tuan`: Photographer Staff — `tuan@gradstudio.test`
- `staff3`: Staff — `staff3@gradstudio.test` (PA#4 unassigned staff/S4/S5 test account)
- `superadmin`: Superadmin — `superadmin@gradstudio.test`

Tokens are granted via the sign-in endpoint `POST /api/auth/login`. During the Mock API stage (PA#3), tokens maintained the format `token-<account_name>`; in PA#4 (Express back end), `POST /api/auth/login` issues a signed `HS256` JWT (8-hour expiry), while `{{token:<account_name>}}` remains the contract-check placeholder.

Every endpoint except `POST /api/auth/login` and the public `GET /api/catalog` requires this header. A request with a missing, malformed or unknown token answers `401 Unauthorized`; a valid token whose role is not listed in the endpoint's **Roles** column answers `403 Forbidden`. Each resource file may omit these two examples when the answer is exactly this rule.

---

## 3. One Error Shape

Every error response returned by the system (HTTP status $\ge 400$) **must** adhere strictly to a single, standardized JSON structure:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Invalid request payload.",
    "fields": {
      "email": "Invalid email address format",
      "password": "Password must contain at least 6 characters"
    }
  }
}
```

### Detailed Rules:
1. `code` (string, required): Standard error identifier in SCREAMING_SNAKE_CASE (e.g., `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_SERVER_ERROR`).
2. `message` (string, required): Concise, user-friendly description of the error.
3. `fields` (object, optional):
   - **Mandatory for `400 Bad Request`**: An object mapping invalid field names directly to localized validation error messages, enabling the user interface to display error notices next to matching inputs.
   - For other status codes (`401`, `403`, `404`, `409`, `500`), `fields` may be omitted or empty `{}`.
4. **Global Write Validation Rules (`POST` / `PUT` / `PATCH`)**:
   - Malformed JSON payloads return `400 Bad Request` in this same error shape.
   - Missing required body fields or invalid field values return `400 Bad Request` with `fields`.
   - Unknown or undocumented fields in request bodies are rejected (`400`) or stripped by schema validation and are **never** persisted.
   - Unknown path `:id` parameters (and unknown target resource IDs in booking/payment actions) return `404 Not Found`, unless an endpoint contract explicitly specifies `400` (such as `ignoreBookingId` in `04-schedule.md`).

---

## 4. Standard HTTP Status Codes

| Status Code | Standard Name | Usage in System |
|---|---|---|
| `200` | `OK` | Request succeeded; returned for standard GET queries and successful updates. |
| `201` | `Created` | Resource successfully created (conversation, booking, message, account). |
| `400` | `Bad Request` | Malformed payload, missing required parameters, or validation failure (includes `fields` object). |
| `401` | `Unauthorized` | Missing, invalid, or expired Bearer token. |
| `403` | `Forbidden` | Authenticated user lacks permission to perform this action (role mismatch or resource owner mismatch). |
| `404` | `Not Found` | Resource identifier (`:id`) was not found in the system. |
| `409` | `Conflict` | Business logic conflict (e.g. creating booking before customer agrees to proposed slot, staff/room schedule clash). |
| `500` | `Internal Server Error` | Server internal failure (used in test mode `MOCK_MODE=error`). |

---

## 5. Master Endpoint Table

This table enumerates all 31 active PA#4 endpoints across the 11 main-flow steps (G1–G11), mapped to 10 granular contract files in `docs/api/`. (`POST /api/payments/test-result` was used only in the PA#3 mock stage and is retired in PA#4 in favor of `POST /api/payments/vnpay/return`.)

| Method | Path | Roles | File Contract | Main Flow Step |
|---|---|---|---|---|
| POST | /api/auth/login | Visitor | `01-auth.md` | G2: Sign in to system |
| POST | /api/auth/logout | Authenticated | `01-auth.md` | G2: Sign out |
| GET | /api/auth/me | Authenticated | `01-auth.md` | G2: Current authenticated user profile |
| GET | /api/catalog | Visitor, Customer | `02-catalog.md` | G1: Packages, services, prices, extras, accessories, feedback |
| GET | /api/conversations | Customer, Admin | `03-chat.md` | G3, G4: Admin gets all conversations by 4 status tabs; Customer gets only their own |
| POST | /api/conversations | Customer | `03-chat.md` | G3: Customer initiates inquiry / booking request |
| GET | /api/conversations/:id | Customer, Admin | `03-chat.md` | G3, G4: Conversation details and message history |
| POST | /api/conversations/:id/messages | Customer, Admin | `03-chat.md` | G3, G4: Send new message |
| POST | /api/conversations/:id/propose-time | Admin | `03-chat.md` | G5, G6: Admin posts proposed shoot schedule to chat |
| POST | /api/conversations/:id/respond-proposal | Customer | `03-chat.md` | G6: Customer accepts or rejects proposed shoot schedule |
| GET | /api/schedule | Admin | `04-schedule.md` | G5, G10: Staff, rooms and busy slots of one day (`?date=YYYY-MM-DD`) |
| POST | /api/schedule/clash-check | Admin | `04-schedule.md` | G5: Check staff/room availability & suggest free slots |
| POST | /api/bookings | Admin | `05-bookings.md` | G6: Create confirmed booking from chat (409 if not agreed) |
| GET | /api/bookings | Customer, Admin | `05-bookings.md` | G7, G10: List my bookings / list all studio bookings |
| GET | /api/bookings/:id | Customer, Admin, Staff | `05-bookings.md` | G7, G10: Booking details |
| PATCH | /api/bookings/:id | Admin | `05-bookings.md` | G10: Modify booking schedule (with clash check) or cancel |
| POST | /api/bookings/:id/final-link | Admin | `05-bookings.md` | G10: Attach final downloadable photos link |
| POST | /api/payments/deposit | Customer | `06-payments.md` | G7: Initiate 30% deposit payment (VNPay sandbox) |
| POST | /api/payments/vnpay/return | Customer | `06-payments.md` | G7, G9: Verify VNPay sandbox return signature, amount, txn_ref & apply payment (idempotent) |
| POST | /api/payments/remaining | Customer | `06-payments.md` | G9: Initiate 70% remaining balance payment |
| GET | /api/reminders | Customer | `07-reminders.md` | G7: List upcoming reminders and notification status |
| GET | /api/staff/jobs | Staff | `08-jobs.md` | G8: Assigned staff tasks and shoot sessions |
| PATCH | /api/staff/jobs/:id | Staff | `08-jobs.md` | G8: Update staff job status |
| POST | /api/staff/jobs/:id/previews | Staff | `08-jobs.md` | G8: Upload watermarked preview photos |
| GET | /api/previews/:id | Customer, Admin, Staff | `08-jobs.md` | G8, G9: Authenticated preview image download (`Content-Type` from magic bytes, `nosniff`) |
| POST | /api/gallery/:id/select | Customer | `09-gallery.md` | G9: Customer submits up to 30 selected photos for retouch |
| POST | /api/gallery/:id/receive | Customer | `09-gallery.md` | G9: Customer presses Nhận ảnh -> booking becomes Hoàn thành |
| GET | /api/admin/accounts | Superadmin | `10-admin.md` | G11: List administrator accounts |
| POST | /api/admin/accounts | Superadmin | `10-admin.md` | G11: Create new administrator account |
| GET | /api/admin/settings | Superadmin | `10-admin.md` | G11: View studio opening hours and reminder configurations |
| PUT | /api/admin/settings | Superadmin | `10-admin.md` | G11: Update studio configurations |

## 6. Class-wide Payment Clarification (2026-12-08)

These PO rulings apply to the PA#4 payment flow:

1. **One active checkout and one applied payment per booking and payment type**: While a deposit or remaining-payment transaction is `pending` and unexpired, the customer continues that transaction instead of creating another. A new initiation request returns `409` with the exact expiry. After expiry, a replacement may be created, but confirmation serializes and permits only the first eligible, timely capture to commit. That capture is final even if a later callback has an earlier provider timestamp; additional valid captures are recorded for reconciliation without increasing credit or repeating downstream work. Gateway-verified terminal failure/cancellation permits retry; closure or lost connectivity does not. Suspicious, unfinished or missing-timing outcomes remain unresolved and are not retried until provider lookup confirms the final state. The system expiry must match the selected gateway's deadline; there is no universal 15-minute duration.
2. **Deposit received but slot taken (existing Q2)**: Keep the booking at `Chờ cọc 30%`, show the received amount and that the studio will contact the customer to arrange a new time, and hide deposit checkout while the payment is `paid_unapplied`. Admin recovery and refund handling follow the existing Q2 rules in `05-bookings.md` and `06-payments.md`.
3. **Successful payment after expiry**: Record it for reconciliation as `received_late`, but do not count it toward the 30% deposit or 70% balance and do not apply it to the booking. The Admin booking detail must show the amount and `hoàn tiền ngoài hệ thống`; showing it in the booking list is optional. A separate payment-monitoring screen is not required.

---

## Changes

- **2026-11-23** (Trung Kiên):
  - Initialized master API contract `docs/api/README.md` for milestone PA#3.
  - Standardized `/api` base path and `Bearer {{token:<name>}}` authentication header format.
  - Formalized `One Error Shape` schema with dedicated `fields` object for `400 Bad Request`.
  - Defined master table of 29 standard endpoints across 11 main-flow steps (G1–G11) and 4 user roles.

- **2026-11-25** (Hạ Uyên, agreed by the team in the endpoint review):
  - Added `GET /api/schedule` (Admin, `04-schedule.md`) so the clash check (G5) and reschedule (G10) forms load staff, rooms and busy slots from the API instead of hard-coding them. The table now lists 30 endpoints.
  - Opened `GET /api/conversations` to Customer (own conversations only) so `/chat` can find the signed-in customer's conversation when opened directly.
  - Stated the general 401/403 rule for authenticated endpoints in section 2.

- **2026-11-27**:
  - Standardized the master change-history heading to `## Changes`, matching the endpoint contract files.

- **2026-12-09**:
  - Recorded the team's 4 default decisions for open brief scenarios (applied for PA#4 unless a class-wide PO ruling differs):
    1. **Q1 (Failed/cancelled deposit payment)**: Booking remains `Chờ cọc 30%`, UI displays the reason and a "Thử lại" button; no booking data is modified.
    2. **Q2 (Deposit succeeds but slot was taken in the meantime)**: Booking remains `Chờ cọc 30%`, API/UI reports the reason and suggests open slots; Admin contacts the customer in chat (refund is out of scope). A failed recovery reschedule preserves the original booking and `paid_unapplied` payment. A successful recovery reserves the new slot, applies that payment, creates jobs/reminder once, and sends the agreed chat notification. A replay after recovery reports the resolved paid/current booking state without repeating side effects.
    3. **Q3 (Customer schedule agreement)**: Customer agrees/declines via the "Đồng ý" / "Từ chối" buttons attached to the Admin's latest proposed slot in the conversation (`POST /api/conversations/:id/respond-proposal`).
    4. **Q4 (Admin reschedules an already-booked appointment)**: Admin reschedules via R1 clash check at the new time, keeps the paid deposit amount unchanged, and notifies the customer in chat; no additional deposit is required.

- **2026-12-10**:
  - Clarified the Q2 recovery transition and post-recovery VNPay replay response consistently in `05-bookings.md` and `06-payments.md`: failed reschedules preserve the original state; successful reschedules apply the existing deposit and create downstream work/reminder/notification once.

- **2026-12-11**:
  - Recorded the class-wide PO rulings from 2026-12-08 in section 6 and the detailed booking/payment contracts: one unexpired pending transaction per booking/payment type, gateway-matched expiry and retry behavior, explicit customer messaging when a paid deposit cannot be applied because the slot was taken, and Admin-only booking-detail visibility for payments received after expiry. Late payments are recorded for reconciliation but never counted toward the booking's deposit or remaining balance.

- **2026-12-12**:
  - Clarified that the first eligible, timely capture to commit under the booking/payment-type lock is final; added both callback orders for deposit and remaining payment, and defined provider versus server timestamps in reconciliation records.
  - Recorded independent payment/scheduling clocks and unresolved provider-result handling.
