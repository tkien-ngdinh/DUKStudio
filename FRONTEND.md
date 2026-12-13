# FRONTEND.md — DUKStudio

Operational manual, demo accounts specification, and routing architecture for the React Front-end application of DUKStudio (GradStudio) — CSC13008 PA#3.

---

## 1. Team

| # | Student Name | Student ID | Assigned Tasks |
|:---:|---|:---:|---|
| 1 | Nguyễn Đình Trung Kiên | 24120195 | Architecture, Mock Server, Auth, Jobs (G2, G8, G11) |
| 2 | Nguyễn Thanh Hạ Uyên | 24120243 | Conversations, Clash check, Booking Admin (G4, G5, G6, G10) |
| 3 | Dương Thị Bích Diệp | 24120247 | Home, Customer Chat, Booking/Deposit, Gallery (G1, G3, G7, G9) |

---

## 2. How to run it

### Start Mock API Server:
```sh
# From repository root
node mock/server.mjs
```
By default, the Mock Server listens on `http://localhost:3001`. The four testing modes can be configured via environment variables:
- `MOCK_MODE=normal node mock/server.mjs` (standard latency ~150ms)
- `MOCK_MODE=slow node mock/server.mjs` (2s artificial delay to verify loading states)
- `MOCK_MODE=error node mock/server.mjs` (returns HTTP 500 to verify in-place retry behavior)
- `MOCK_MODE=empty node mock/server.mjs` (recursively converts arrays to `[]` to verify empty states)

### Start Client (Development):
```sh
cd client
npm ci
npm run dev
```
The browser opens at `http://localhost:5173`. All `/api` requests are proxied automatically to `http://localhost:3001`.

### Run Production Preview (Offline evaluation):
```sh
cd client
npm run build
npx vite preview
```
The preview server serves `client/dist/` at `http://localhost:4173` without requiring an internet connection.

---

## 3. Demo accounts

Demo accounts table parsed by automated verification suites (`contract-check`):

| Name in examples | Role | E-mail or User name | Password | Role notes |
|---|---|---|---|---|
| linh | customer | linh@gradstudio.test | linh-demo | Customer booking graduation shoot |
| thao | admin | thao@gradstudio.test | thao-demo | Studio Admin consulting and confirming bookings |
| mai | staff | mai@gradstudio.test | mai-demo | Makeup artist (busy 08:00–12:00 on Oct 24) |
| tuan | staff | tuan@gradstudio.test | tuan-demo | Photographer (assigned to GS-1024 / GS-1023) |
| superadmin | superadmin | superadmin@gradstudio.test | superadmin-demo | Superadmin (opening hours & reminder settings) |
| customer2 | customer | customer2@gradstudio.test | customer2-demo | PA#4 backend ownership checks only; not a PA#3 mock account |

---

## 4. Routes

List of client routes in the React SPA (using `BrowserRouter`):

| Path | Role | Step | API Endpoints Invoked | View Description |
|---|---|---|---|---|
| `/` | Visitor, Customer | G1 | `GET /api/catalog` | Home landing page, package catalog, pricing table, customer reviews |
| `/login` | Everyone | G2 | `POST /api/auth/login` | Unified authentication view across all 4 roles |
| `/chat` | Customer | G3, G6 | `GET /api/conversations`, `POST /api/conversations`, `GET /api/conversations/:id`, `POST /api/conversations/:id/messages`, `POST /api/conversations/:id/respond-proposal` | Chat with the studio, booking request form, accept or decline the proposed time |
| `/admin/conversations` | Admin | G4 | `GET /api/conversations`, `GET /api/conversations/:id` | Studio conversation list grouped into 4 status tabs (Chưa trả lời, Đang tư vấn, Đã chốt lịch, Hoàn thành) |
| `/admin/conversations/c-1003` | Admin | G4, G5, G6 | `GET /api/conversations/:id`, `POST /api/conversations/:id/messages`, `GET /api/schedule`, `POST /api/schedule/clash-check`, `POST /api/conversations/:id/propose-time`, `POST /api/bookings` | Admin chat view: reply, clash check, propose a time, Tạo booking (disabled with the reason until the customer agrees) |
| `/my-bookings` | Customer | G7 | `GET /api/bookings`, `GET /api/reminders` | Customer shoot schedule list and reminder notifications |
| `/bookings/GS-1023` | Customer | G7 | `GET /api/bookings/GS-1023` | Booking details: package, agreed times, price, 30% deposit (already paid) and remainder |
| `/bookings/GS-1024` (after G6) | Customer | G7 | `GET /api/bookings/GS-1024`, `POST /api/payments/deposit` | New booking at Chờ cọc 30% and the deposit button; before G6 it shows a not-found message |
| `/payment/test` (after G7) | Customer | G7 | `POST /api/payments/test-result` | Test payment page, labelled as a test, with a successful and a failed payment; opened without a payment it shows a message |
| `/staff/jobs` | Staff | G8 | `GET /api/staff/jobs`, `PATCH /api/staff/jobs/:id`, `POST /api/staff/jobs/:id/previews` | Staff task assignment dashboard and preview photo upload |
| `/gallery/GS-1023` | Customer | G9 | `GET /api/bookings/GS-1023`, `POST /api/gallery/GS-1023/select`, `POST /api/payments/remaining`, `POST /api/gallery/GS-1023/receive` | Photo gallery to select up to 30 photos, settle 70% balance, mark received |
| `/admin/bookings` | Admin | G10 | `GET /api/bookings` | Studio master booking management dashboard |
| `/admin/bookings/GS-1023` | Admin | G10 | `GET /api/bookings/GS-1023`, `GET /api/schedule`, `PATCH /api/bookings/GS-1023`, `POST /api/bookings/GS-1023/final-link` | Booking management: reschedule with the clash check, cancel, add the final file link |
| `/superadmin/settings` | Superadmin | G11 | `GET /api/admin/accounts`, `POST /api/admin/accounts`, `GET /api/admin/settings`, `PUT /api/admin/settings` | Administrator account provisioning and studio configuration |
| any other path | Everyone | n/a | none | Not-found page with a link back to the home page |

Rules for every protected route: a signed-out visitor is sent to `/login` and returned to the route they asked for after signing in; a signed-in user with the wrong role sees a forbidden message. Ids such as `GS-1023` and `c-1003` exist from the first start of the mock (`mock/data/seed.json`); `GS-1024` exists only after the Admin creates the booking in G6.

---

## 5. Product owner decisions

### Posts from the product owners that we rely on

All come from one thread in the course Facebook group (#WAD2431), "GradStudio — questions for the product owners": <https://www.facebook.com/share/p/1ABTMQzi9t/>. The answers below were written by the product owner Nhật Vy under questions from other teams, so each applies to every team (brief, section 6). It is the only source we use besides the brief.

| Decision from the post | What it decided | Where we use it |
|---|---|---|
| Paying the 70% | "After the shoot" is a job state, not the clock: the 70% button unlocks only when the photographer job of the booking is Hoàn thành and the customer has saved a photo selection; before that it is locked with the reason in words. | [docs/api/06-payments.md](docs/api/06-payments.md), `/gallery/:id` |
| Photo selection | The customer picks from 1 to the package limit (30 for GS-1024); an empty list is a 400; the list can change until the 70% is paid and is locked after. | [docs/api/09-gallery.md](docs/api/09-gallery.md), `/gallery/:id` |
| Customer declines a proposed time | The conversation stays Đang tư vấn, the Admin can propose again as often as needed, and Tạo booking stays disabled until the customer agrees. | [docs/api/03-chat.md](docs/api/03-chat.md), `/chat`, `/admin/conversations/:id` |
| A new proposal | A new proposal replaces the old one: the old one can no longer be accepted or declined and the screen says it was replaced, so only one time waits for an answer. | [docs/api/03-chat.md](docs/api/03-chat.md) |
| Cancelling a booking | Only the Admin cancels, from Chờ cọc 30% or Đã đặt lịch; the status is Đã hủy for Admin and customer; there is no refund state, the studio refunds outside the system. | [docs/api/05-bookings.md](docs/api/05-bookings.md), `/admin/bookings/:id` |
| Rescheduling | The customer does not have to agree again; the server runs the clash check at the new time and rejects a clash with the reason; the status stays the same. | [docs/api/05-bookings.md](docs/api/05-bookings.md), [docs/api/04-schedule.md](docs/api/04-schedule.md) |
| Opening hours | A time outside the opening hours set by the Superadmin is refused with the reason in words, like a clash; the customer's wished time is not blocked. | [docs/api/04-schedule.md](docs/api/04-schedule.md), `/superadmin/settings` |
| Failed payment | The booking keeps its status, the customer sees a clear message and can try again; there is no limit on attempts. | [docs/api/06-payments.md](docs/api/06-payments.md), `/payment/test` |
| Price | Price and deposit come from the package; extras (make-up, costume rental) add no price; the Admin cannot edit the price. | [docs/api/05-bookings.md](docs/api/05-bookings.md), [docs/api/02-catalog.md](docs/api/02-catalog.md) |
| Clash check | Checked by person and room only, never by costume stock; the intervals are half open, so 14:00 can follow a slot that ends at 14:00. | [docs/api/04-schedule.md](docs/api/04-schedule.md) |
| Reminders | A reminder is worked out from the earliest milestone of the booking, and the account shows its e-mail status; the same text can go by e-mail. | [docs/api/07-reminders.md](docs/api/07-reminders.md), `/my-bookings` |

### Decisions our team made

1. **One brand, two names.** The team and the repository are DUKStudio; the product shown on every page is GradStudio. See [AGENTS.md](AGENTS.md) (section 1).
2. **One error shape for every status of 400 or more**, and a 400 lists each wrong field under `fields` so forms can show it next to the input. See [docs/api/README.md](docs/api/README.md).
3. **Demo accounts and stable tokens** (`token-<account name>`, kept when the mock restarts) are used by the PA#3 client with the original five accounts. PA#4 also seeds `customer2` for backend ownership checks; its credentials are listed in section 3 so `contract-check` can resolve `{{token:customer2}}` against the PA#4 server. See [docs/api/01-auth.md](docs/api/01-auth.md).
4. **Clash check explains itself in words** and offers a free slot: 09:00 clashes because Mai is busy 08:00–12:00, try 14:00. A clash is never shown by colour alone.
5. **Test payment page with a Success and a Failure button**, labelled as a test payment, that follows the same redirect and result handling as a real gateway so PA#4 only changes the destination.
6. **Changing role means signing out and signing in again.** There is no role switch button, and the login screen has exactly one e-mail or user name field, one password field and one submit button.
7. **Contract before code.** The client calls only endpoints written in `docs/api/`; a missing endpoint is added to the contract and committed first, and `docs/api/` and `mock/` are not edited to hide a client problem. See [AGENTS.md](AGENTS.md) (section 9).

---

## 6. Libraries

| Package | Version range | Why |
|---|---|---|
| `react`, `react-dom` | ^18.3.1 | UI components |
| `react-router-dom` | ^6.28.0 | Routing with `BrowserRouter` |
| `vite` (dev) | ^6.0.11 | Dev server, production build, `/api` proxy for both `dev` and `preview` |
| `@vitejs/plugin-react` (dev) | ^4.3.4 | JSX transform for Vite |

No UI kit, CSS framework, state library, form library or icon font. Styles are plain CSS (`client/src/styles/`) built on the PA#2 `style.css` tokens. Fonts and images are served from the repository, so the build works offline. The mock server and `tools/contract-check.mjs` use only Node built-in modules.

---

## 7. Not done

All G1–G11 screens and all 30 contract endpoints are implemented against the mock. What is not done:

- **Real services (PA#4 work).** The payment gateway, e-mail delivery of reminders and preview file storage are simulated by the mock. Mock data lives in memory and resets when the mock restarts, apart from the stable tokens.
- **Hand check still open for the Admin screens:** hover and focus on the booking id link with a real pointer and Tab.
- **`makeup: null` in the `c-1003` proposal.** The contract says a string; the portrait package has no make-up session, so the seed keeps `null`.
- **Customer chat shows the proposal date as `2026-10-17`** while the Admin chat shows `17/10/2026`.
- **Product owner answers not built in the mock** (the contract does not describe them either): a payment that expires after 15 minutes and blocks cancelling or rescheduling while it is pending, and the reminder e-mail status "Gửi lỗi" (the mock reports only Đã gửi and Chờ gửi).
- **No automated tests for the client.** Verification is the mock modes, the contract check and manual width checks.
