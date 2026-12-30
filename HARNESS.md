# HARNESS.md — DUKStudio (GradStudio)

Product name: **GradStudio**. Team project name: **DUKStudio**. Course: **CSC13008 Web Application Development** (HCMUS, HK1 2026–2027).

This dossier documents the harness that checks GradStudio across the final build (`client/` and `server/`). Sections 1, 2, 3, and 7 were completed in PA#5 Task 8 (PR #51, `9424014`), sections 4 and 5 in Task 9 (PR #52, `d0196aa`), and section 6 in Task 10 (PR #53, `803d371`). In PA#6 STT 7, sections 2 and 3 were updated for the `test:guard` gate and `208/208` test count added in PR #63 (`e437ad1`, `d3bd153`) and PR #64 (`db22e65`, `3f4b8bc`), and section 8 was added as the W2/W3 evidence quick-reference.

## 1. Team

| Name | Student ID | GradStudio areas worked on |
| --- | --- | --- |
| Nguyễn Đình Trung Kiên | 24120195 | **PA#2 (prototype):** `booking.html` appointment review and deposit screen. **PA#3 (front end):** architecture, mock server (`mock/server.mjs`), auth and roles (G2), staff jobs (G8), admin accounts and settings (G11). **PA#4 (back end):** Express scaffold, PostgreSQL schema/seed (`server/db/schema.sql`, `server/scripts/seed.js`), `env.js`/S2, auth/G2/S4, catalog/schedule/S1, G11, client-to-Express integration, contract-check verification, TDD audit. **PA#5:** `AGENTS.md` rules file and trim, ESLint/CI review and coordination, `HARNESS.md` sections 1, 2, 3, and 7 (Task 8, PR #51), retrospective Task 1/2/4 logs and PR #50/#51 closeout (Task 11, PR #54). |
| Nguyễn Thanh Hạ Uyên | 24120243 | **PA#2 (prototype):** `studio.html` studio detail screen. **PA#3 (front end):** admin conversations (G4), clash check (G5), agreement and booking creation (G6), manage bookings (G10). **PA#4 (back end):** VNPay sandbox and SMTP/Mailpit integration, deposit/remaining payment flows (R4, R8, S5/uploads support), reminders CLI and endpoint (R9), `BACKEND.md`, AI-log format/audit. **PA#5:** tracker owner for formatter (Task 3) and pre-commit hook (Task 7), implemented by Diệp in PR #50 (see `AI-LOG.md` `A5`); PR #50 review approval; `HARNESS.md` section 6 and `server/.env.example` audit (Task 10, PR #53); retrospective PR #50 review log (PR #55); PA#5 `AI-LOG.md`/`brief.md` date reordering (PR #56; Task 12 audit note requested in PR #56 review). |
| Dương Thị Bích Diệp | 24120247 | **PA#2 (prototype):** `index.html` landing, services, and chat screen. **PA#3 (front end):** home and catalogue (G1), customer chat and requests (G3), my bookings and deposit (G7), gallery and completion (G9). **PA#4 (back end):** API contract checks, clash check (R1/G5), booking creation and rules (R2, R3, R7), gallery selection and state transitions (R5, R6), ownership checks (S4), staff jobs (G8), sequential proposal IDs. **PA#5:** `pa4` tag, Prettier/ESLint/CI/pre-commit implementation in PR #50, `.gitattributes` LF fix, `*.env` hook guard, lockfile ignore update, `HARNESS.md` sections 4 and 5 (Task 9, PR #52). |

## 2. The gates

All four automated quality gates run from the repository root with the exact commands listed in `package.json` and `.github/workflows/ci.yml` (`AGENTS.md:16` still lists the three PA#5 core gates). `npm run check` chains all four in order.

| Gate | What it checks | Tool & config | Command (repo root) | Where it runs | Commit that added it | Red run / commit → green fix |
| --- | --- | --- | --- | --- | --- | --- |
| Formatter | Code style and LF line endings across `client/src/**/*.{js,jsx,css}`, `client/vite.config.js`, `server/{src,scripts,test}/**/*.js`, and `eslint.config.mjs`. Check-only; never auto-writes. Generated files and lockfiles are excluded via `.prettierignore`. | Prettier `^3.4.0` (`.prettierrc.json`, `.prettierignore`, `.gitattributes`) | `npm run format:check` | Pre-commit hook (staged files) & CI (every push on all branches and PRs into `main`) | `9b01f7d` (config); `46424e7` (`format:check` script); `6e57942` (ignore lockfiles); `e5f76cd` (LF endings) | **Red CI:** [run `51253176499`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253176499) (push to `pa5/gates-ci-setup` at `d5ff7f2`) failed on the **formatter** step (`Code style issues found in 102 files`; lint and test steps were skipped). **Green:** `fbfcb39` (changes `102` files) → [run `51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004). *(`102` matches both CI log `51253176499` and `fbfcb39`; the source of `104` written in `AI-LOG.md` `A7` is unrecorded. `A7` is kept unchanged; before `e5f76cd`, Windows CRLF checkouts also reported `105` files.)* |
| Linter | JS/JSX correctness (`no-unused-vars`, `no-undef`, React JSX rules, `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`) with separate browser, Vite Node-builtin, and CommonJS server scopes; unused `eslint-disable` directives are errors. | ESLint `^9.0.0` (`eslint.config.mjs`, `@eslint/js`, `globals`, `eslint-plugin-react`, `eslint-plugin-react-hooks`) | `npm run lint` | Pre-commit hook (staged JS/JSX/MJS) & CI (every push on all branches and PRs into `main`) | `2b0e7ee` (config); `46424e7` (`lint` script) | **Red local:** `npm run lint` at `d5ff7f2` reported `4` errors (`no-unused-vars` and `react-hooks/exhaustive-deps` across 4 files; verified in `AI-LOG.md` `A4` and `A7` — CI run `51253176499` did **not** reach lint because the formatter failed first). **Green:** `d390aa1` fixed all 4 errors without adding `eslint-disable` comments (`client/src/App.jsx`, `client/src/components/admin/ClashCheckPanel.jsx`, `server/src/routes/conversations.js`, `server/test/vnpay.test.js`), confirmed clean at `fbfcb39` and later CI runs. |
| Test guard | Blocks `.skip`, `.only`, and `todo` markers (member calls, bracket access, property references, quoted/shorthand options) across `server/test/**/*.js` while ignoring comments, strings, and regex literals. | Zero-dependency Node script (`tools/check-no-skipped-tests.mjs`, 405 lines) | `npm run test:guard` | Pre-commit hook (staged `server/test/*.js`) & CI (every push on all branches and PRs into `main`) | `e437ad1` (initial, PA#6 STT 2); `d3bd153` (PR #63 review hardening) | **Red local (disposable files):** exited `1` on all forbidden patterns (`.skip(`, `.only(`, `.todo(`, `test["skip"]`, `{ "skip": true }`, `{ skip }`, `const later = test.skip`, and markers after `/'/`, `` /`/ ``, `/"/`); pre-commit hook blocked a formatted `test.skip` commit (`AI-LOG.md` `A2-pa6-stt2`, `A3-pa6-stt2-review`). **Green:** `Checked 33 test file(s): no .skip, .only, or .todo markers found.` in CI ([`52398746232`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52398746232), [`52398751857`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52398751857), [`52705705835`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52705705835)). *Limit: does not catch edited/deleted assertions; inspect `git diff -- server/test` (`AGENTS.md:38`).* |
| Tests | Node.js built-in test runner against a real disposable PostgreSQL 17 database (`32` `*.test.js` files under `server/test/`, serial `--test-concurrency=1`; `33` `.js` files total including `server/test/helpers/index.js`), covering PA#4 contract, rules R1–R9, and security checks S1–S5 (cached locked install verified in `AI-LOG.md` `A5`). Zero `.skip`, `.only`, or `.todo` markers in `server/test/`; CI also asserts `tests >= 1`, `skipped 0`, `todo 0`, and `cancelled 0` (`d3bd153`). | Node.js 22 test runner (`node --test`) + PostgreSQL 17 (`server/package.json`) | `npm test` (delegates to `npm --prefix server test`) | Local on demand & CI (every push on all branches and PRs into `main`) | `be3da18` (`server` `npm test` script; `.env` loading in `f7176a4`; root alias in `46424e7`; first test file `f9392c7`) | **Red → green test-first pairs:** S2 missing `JWT_SECRET` test `f9392c7` → fix `34d5206`; R9 out-of-range SMTP port test `d234aae` → fix `15d35c6`; PA#6 R9 reschedule test `db22e65` → fix `3f4b8bc`. **Green:** PA#5 `207/207` passed (`51254457004`, `51596822692`); PA#6 `208/208` passed, `0` failed, `0` skipped, `0` todo, `0` cancelled (`bbd7a8c` [`52512828728`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52512828728), `a7691dd` [`52705705835`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52705705835)). |
| CI workflow | Runs locked installs (`npm ci --ignore-scripts` and `npm --prefix server ci --ignore-scripts`), the tracked secret-file check (row below), and all four gates (`format:check`, `lint`, `test:guard`, `test` with summary assertions) on `ubuntu-latest` with Node.js 22 and a `postgres:17` service container. | GitHub Actions (`.github/workflows/ci.yml`) | Runs automatically on every `push` (all branches) and `pull_request` into `main` | GitHub Actions | `5b3de85` (`d3bd153` added `test:guard` and summary assertions) | **Red:** [`51253176499`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253176499) (push) and [`51253197167`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253197167) (PR) at `d5ff7f2` (failed at formatter step). **Green:** PA#5 [`51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004) (`fbfcb39`), [`51534935309`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51534935309) & [`51534940316`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51534940316) (`75a1e05`), [`51596822692`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51596822692) (`d8c647c`); PA#6 [`52512828728`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52512828728) (`bbd7a8c`), [`52705705835`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52705705835) (`a7691dd`). |
| Pre-commit hook | Blocks staged secret/env files (`.env`, `.env.*`, `*.env`, `marking.env`, `*.pem`, `*.key`; matched in any letter case; keeps `*.env.example` allowed); checks exact staged index bytes (including paths with spaces) with Prettier, ESLint, and `tools/check-no-skipped-tests.mjs` (for `server/test/*.js`, including nested paths under POSIX `sh` `case`); exits `1` if required local tools are missing. | POSIX shell hook (`.githooks/pre-commit`) | Local `git commit` after enabling `git config core.hooksPath .githooks` | Local pre-commit hook | `9bcef69` (`44e951e` index-byte/space-path; `d011ff9` `*.env`; `a86914d` case-insensitive; `e437ad1` test guard) | **Blocked `git commit` → retry pass:** with `core.hooksPath=.githooks`, staging dummy `marking.env` (`git add -f`) with `HARNESS.md` and running `git commit` exited `1` with `pre-commit: blocked secret or env file(s):` / `  marking.env`. After `git rm --cached marking.env` and deleting the dummy file, retrying `git commit` passed at `9b79ebb` (`exit 0`). Earlier disposable-clone checks (`AI-LOG.md` `A6` & `A8`) also confirmed the hook blocks unformatted staged JS with a formatted working copy, paths with spaces, staged `no-unused-vars`, and `*.env` while allowing `*.env.example`. In disposable clones on 2026-12-27 (`PA#5` Task 17) and 2026-12-28 (`PA#6` STT 2), dummy `PROD.ENV`/`SERVER.KEY`/`Marking.env` and a formatted `test.skip` file each exited `1`. |
| Secret-file check (CI) | Fails when any tracked file is named `.env`, `.env.*`, `*.env` (including `marking.env`), `*.key` or `*.pem`, in any letter case; `*.env.example` is allowed. | Bash step `Check for tracked secret or env files` in `.github/workflows/ci.yml` (no dependency) | None at the root; the step runs `git ls-files` | GitHub Actions `gates` job, right after checkout (every push on all branches and PRs into `main`) | `d8bd85c` | **Red (local only):** the step's script, extracted from `ci.yml`, exited `1` in a disposable clone for each tracked dummy `.env`, `server/.env.local`, `PROD.ENV`, `server/Marking.env`, `SERVER.KEY` and `dir with space/cert.PEM`. No red CI run exists, because dummy env and key files are never pushed. **Green (local):** exit `0` on the clean tree, which tracks `server/.env.example`. |

## 3. How to run them

Start from a fresh clone checked out at the commit you want to verify (for PA#5 submission grading, `git checkout final`).

### Prerequisites

- **Node.js 22** (on Windows, if PowerShell blocks `npm.ps1`, use `npm.cmd` instead of `npm`).
- **PostgreSQL 17** running locally with a **disposable empty database** for tests (the test helpers drop/reset tables in `DATABASE_URL`).
- **Git** (enable the repository hook once per local clone).

### Fresh-copy setup (from repository root)

```sh
# 1. Enable the tracked pre-commit hook (once per clone)
git config core.hooksPath .githooks

# 2. Install root gate dependencies and server dependencies from lockfiles (no install scripts)
npm ci --ignore-scripts
npm --prefix server ci --ignore-scripts

# 3. Create the disposable test database in PostgreSQL 17
createdb -U postgres gradstudio_test

# 4. Copy the environment template for the server (never commit server/.env)
cp server/.env.example server/.env
```

Fill in `server/.env` with local/disposable values (do not use real credentials) and uncomment `APP_NOW` before running `npm test` (do not leave `PORT=` or `APP_NOW=` empty; comment them out instead). Without `APP_NOW`, `server/src/config/clock.js` falls back to the live clock and 2/207 tests fail when timestamps tick a few milliseconds apart (`server/test/r5-gallery-select.test.js:497` and `server/test/r6-booking-state.test.js:261`, see PR #53 and `BACKEND.md` section 2). For example:

```sh
DATABASE_URL=postgresql://postgres:<password>@127.0.0.1:5432/gradstudio_test
JWT_SECRET=<long-random-local-secret>
APP_NOW=2026-10-23T14:00
```

`server/src/config/env.js` is the only module that reads `process.env`.

| Variable in `server/.env.example` | Purpose in setup and tests |
| --- | --- |
| `PORT` | HTTP port for `npm start` (integer `0–65535`, default `3001`). |
| `DATABASE_URL` | Required local PostgreSQL 17 connection URL (use a disposable DB for `npm test`). |
| `JWT_SECRET` | Required long random signing secret; server refuses to start if missing or blank (S2). |
| `APP_NOW` | Application clock timestamp in Vietnam time (`UTC+07:00`), e.g. `2026-10-23T14:00` (commented out in `server/.env.example`; uncomment before `npm test`, and do not leave `APP_NOW=` empty). |
| `UPLOAD_DIR` | Directory for uploaded preview photos outside `server/src/` (default `./uploads`). |
| `CORS_ORIGIN` | Present in template but unused by `server/src/config/env.js`; no CORS header is emitted because the app uses the Vite proxy (S3). |
| `VNP_TMN_CODE`, `VNP_HASH_SECRET`, `VNP_URL`, `VNP_RETURN_URL` | VNPay **sandbox** values for payment tests and return URL (`http://localhost:4173/thanh-toan/ket-qua`). Use only the documented sandbox host. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Local SMTP catcher settings for reminders (e.g. Mailpit on `127.0.0.1:1025`; user/pass empty locally). |

### Gate commands (run from repository root)

These match `package.json` and `.github/workflows/ci.yml` verbatim (`AGENTS.md:16` still lists the three PA#5 core gates without `test:guard`):

```sh
npm run format:check
npm run lint
npm run test:guard
npm test
```

To run the full PA#4 server runbook (`npm run seed`, `npm start`, `npm run reminders`, and `contract-check.mjs`), follow [`BACKEND.md`](BACKEND.md).

### GitHub Actions

- Actions page: https://github.com/tkien-ngdinh/DUKStudio/actions
- Workflow definition: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)

## 4. Rules file timeline

Verified from `git log --follow -p -- AGENTS.md` (`100` commits total, `2026-11-06` to `2026-12-27`). Starting in PA#4 (`5a36111`–`a36bf6b`; formally recorded as a rule in `4a07a12`), each new, modified, or removed nonblank rule line was committed separately so every change can be reviewed and audited individually.

### Milestone summary

Ranges in the table below are **inclusive** (both endpoints counted).

| Milestone | Commit range | Count | Date(s) | Author(s) | What changed and why |
| --- | --- | ---: | --- | --- | --- |
| PA#2 (prototype) | `37988ec`–`49a207f` | 3 | 2026-11-06 to 2026-11-09 | Trung Kien | Created `AGENTS.md` with static HTML/CSS prototype conventions, then aligned page names, stylesheet, spacing scale, fonts, `#dich-vu` anchor, 2x2 studio grid/table, and booking CTA text. |
| PA#3 (front end) | `64a5cc0`–`cb9c26d` | 4 | 2026-11-24 to 2026-11-27 | Trung Kien, nguyenthanhhauyen, bicdiep | Replaced prototype rules with React/Vite front-end rules, UX states, brief status names and button labels, the 30-endpoint contract list, and corrected contract/PO status notes. |
| PA#4 (back end) | `5a36111`–`a36bf6b` | 59 | 2026-12-09 | Trung Kien | Removed obsolete PA#3 instructions (`5a36111`) and built the PA#4 server harness rules line by line: scope, Node/Express/PostgreSQL stack, Git workflow, Never list, completion checks, and evidence policy. |
| PA#5 (rule additions) | `719c3c3`–`d5ff7f2` | 8 | 2026-12-21 | Trung Kien | Added PA#5 harness scope, client stack, shared local/CI commands, markup and client auth recovery checks, anti-weakening guard for lint/CI gates, and PA#5 `AI-LOG.md` tracking rules. |
| PA#5 (trim) | `e01fba3`–`2b03ab5` | 25 | 2026-12-24 | Trung Kien | Trimmed `AGENTS.md` from `1,184` words (`69` lines at `d5ff7f2`) to `471` words (`40` lines at `2b03ab5`) so assistant context stays concise and aligned with `.githooks/pre-commit`, `BACKEND.md`, and CI. |
| PA#5 (Task 16 / O5) | `dca0815` | 1 | 2026-12-27 | Trung Kien | Added Never-list rule forbidding `npm run reminders` against a real SMTP server (`489` words, `41` lines at `dca0815`). |
| **Total** | `37988ec`–`dca0815` | **100** | 2026-11-06 to 2026-12-27 | All 3 team members | Full `AGENTS.md` evolution tracked without history rewrites. |

### PA#2 — Static prototype rules (3 commits)

| SHA | Date | Author | What changed and why |
| --- | --- | --- | --- |
| `37988ec` | 2026-11-06 | Trung Kien | Add initial `AGENTS.md` project rules for the static HTML/CSS prototype. |
| `1e488e8` | 2026-11-06 | Trung Kien | Align page names, stylesheet name, spacing scale, and final user flow with the PA#2 screens. |
| `49a207f` | 2026-11-09 | Trung Kien | Align font rule, `#dich-vu` anchor, studio 2x2 grid/table, and booking CTA text. |

### PA#3 — React front-end rules (4 commits)

| SHA | Date | Author | What changed and why |
| --- | --- | --- | --- |
| `64a5cc0` | 2026-11-24 | Trung Kien | Update `AGENTS.md` for the React front end, API contract, and UX state requirements. |
| `4e285f3` | 2026-11-25 | nguyenthanhhauyen | Use brief status names and button labels and list the 30 endpoints. |
| `e5ad715` | 2026-11-27 | bicdiep | Correct contract and project status notes. |
| `cb9c26d` | 2026-11-27 | bicdiep | Clarify PO context in catalog contract and mock notes. |

### PA#4 — Back-end rules built line by line (59 commits, all 2026-12-09, Trung Kien)

The first commit (`5a36111`) removed the PA#3 front-end instructions; the remaining 58 added or refined focused, individually reviewable PA#4 server rules.

| SHA | What changed and why |
| --- | --- |
| `5a36111` | Remove obsolete PA#3 front-end instructions before introducing PA#4 rules. |
| `1dd89b2` | Identify the PA#4 back-end milestone. |
| `c21956d` | Record back-end assignment scope. |
| `a916b4e` | Record ownership of `AGENTS.md`. |
| `22806cc` | Retain team identity for back-end work. |
| `fe9f729` | Introduce back-end scope constraints section. |
| `4d81c30` | Preserve the written API surface in `docs/api/`. |
| `aaffae9` | Name server rule (R1–R9) and security (S1–S5) requirements. |
| `db3f21f` | Introduce the server stack section. |
| `c7b7a07` | Record Node.js runtime and Express structure. |
| `c27035f` | Record the local PostgreSQL database boundary. |
| `367d6dc` | Record approved server libraries. |
| `3145348` | Centralize `process.env` reads in `env.js` and require `JWT_SECRET`. |
| `713063d` | Record the application clock (`clock.js` / `APP_NOW`) boundary. |
| `6052d98` | Introduce the shared Git workflow section. |
| `157b83b` | Require ownership coordination before editing shared files. |
| `23f73fc` | Require accurate git commit identity. |
| `7a1f061` | Record team branch conventions (`kien/...`, `diep/...`, `uyen/...`). |
| `9f7546b` | Record the cross-review cycle (`Kiên -> Diệp -> Uyên -> Kiên`). |
| `1677cbf` | Require contract changes before implementation. |
| `5f1a8e4` | Require red-test commit before implementation (TDD). |
| `d58952d` | Record focused English commit message conventions. |
| `6e7ebdb` | Require checkpoints before each implementation request. |
| `4a07a12` | Require incremental one-line-per-commit history for `AGENTS.md`. |
| `c340881` | Introduce back-end prohibitions (Never list). |
| `e73fcae` | Prohibit committed environment secrets; require placeholders in `.env.example`. |
| `ed18cb2` | Prohibit unrestricted wildcard CORS. |
| `510b94d` | Prohibit request-built SQL strings (use parameterized queries). |
| `b4544c7` | Protect established tests from weakening. |
| `6c7d1b6` | Protect contracts and seed data from test bypasses. |
| `003af65` | Prohibit dependencies with install scripts. |
| `d882183` | Restrict payment gateway calls to the sandbox. |
| `29b594d` | Require explicit authorization for agent Git mutations. |
| `ff68c1d` | Protect canonical database schema (`server/db/schema.sql`). |
| `2992cd5` | Retain team approval requirement for dependency changes. |
| `d3bf07a` | Retain English-only project documentation rule. |
| `960f3fd` | Introduce back-end completion checks section. |
| `090b322` | Require clean installation verification (`npm ci --ignore-scripts`). |
| `921d524` | Require isolated back-end test execution against test `DATABASE_URL`. |
| `dc02097` | Require repeatable fresh seeding (`npm run seed`). |
| `83e677c` | Require contract verification against the real server. |
| `73a3705` | Require documented back-end acceptance checks. |
| `c6744b0` | Require `git diff -- server/test` and staged-path inspection. |
| `3173be6` | Distinguish required checks from completed evidence (report unrun as pending). |
| `b8a9d0d` | Introduce evidence publication policy section. |
| `26aeefd` | Preserve accepted published evidence baseline. |
| `e01acbd` | Keep active PA#4 evidence local and traceable. |
| `4532e99` | Separate required evidence from private working notes. |
| `084292f` | Protect private working records and verify submission packaging. |
| `3d97147` | Preserve submitted history while allowing new PA#4 log entries. |
| `8578289` | Require root evidence files and same-day entry commits. |
| `73fc763` | Keep evidence trackable without backdating or reconstructing history. |
| `7b71512` | Require integer VND money amounts. |
| `2e18cd4` | Require single application error handler and request validation. |
| `e315ccd` | Require explicit `HS256` JWT verification (`jwt.verify`). |
| `0cbd78a` | Require upload magic-byte validation, size limit, and server-generated names. |
| `4dd2007` | Require rule-prefixed test names without skipped coverage. |
| `aebb770` | Record `npm start`, `npm run seed`, and `npm run reminders` commands. |
| `a36bf6b` | Explicitly prohibit `.skip`, `.only`, and `todo` tests. |

### PA#5 — Harness rule additions (8 commits, all 2026-12-21, Trung Kien)

All commits in this table share the date in the heading above (`2026-12-21`).

| SHA | What changed and why |
| --- | --- |
| `719c3c3` | Identify the PA#5 harness milestone. |
| `c1ddb92` | State the PA#5 assignment scope. |
| `e24b7de` | Record the React/Vite client stack in `client/`. |
| `4baebfb` | Require shared local and CI gate commands aligned with `HARNESS.md`. |
| `c135b92` | Require W3C Nu markup checks and accessible names after semantic HTML changes (Section 5 Incident 1 / `4b619fe` / `AI-LOG.md` Entry 8). |
| `e90ac2b` | Require client auth recovery checks for `401` and stale responses (Section 5 Incident 2 / `697f42d` / `AI-LOG.md` Entry 19). |
| `5dc7c9b` | Protect lint rules, source exclusions, and CI checks from weakening (PA#5 anti-weakening team decision). |
| `d5ff7f2` | Protect submitted PA#2–PA#4 logs and track PA#5 entries under `## PA#5`. |

### Note on subject-only commits (`374f01c..b102d81`)

All `23` commits in the range `374f01c..b102d81` (exclusive of `374f01c`, starting at `9b01f7d`; `2026-12-21` to `2026-12-24`) contain only a subject line with **no commit body** explaining *why* the change was made:

- **Gate/CI setup, fixes, and log (11 commits, Duong Thi Bich Diep):** `9b01f7d`, `2b0e7ee`, `46424e7`, `f291f35`, `5b3de85`, `9bcef69`, `d390aa1`, `fbfcb39`, `e5f76cd`, `44e951e`, `b102d81`.
- **PA#5 `AGENTS.md` rule additions (8 commits, Trung Kien):** `719c3c3`, `c1ddb92`, `e24b7de`, `4baebfb`, `c135b92`, `e90ac2b`, `5dc7c9b`, `d5ff7f2`.
- **PR #50 review records (4 commits, Trung Kien):** `51c0149`, `ccb78e7`, `0b85186`, `5c591ab`.

These commits were made before the trim commit `2231785` (`2026-12-24`) tightened the rule to require commit bodies explaining *why*. All `59` PA#4 `AGENTS.md` commits also used subject lines only (`0/59` have commit bodies); because `AGENTS.md` forbids rewriting shared history, none of these commits were amended.

### PA#5 — Trim (25 commits, all 2026-12-24, Trung Kien)

The trim (PR #50 review / `AI-LOG.md` `A9`, shortening `AGENTS.md` to a ~2-minute read) removed verbose PA#4 runbook prose (`e01fba3`) and re-added concise rules one nonblank line per commit (`99a9a46`–`2b03ab5`), reducing `AGENTS.md` from **`1,184` words (`69` lines at `d5ff7f2`) to `471` words (`40` lines at `2b03ab5`)**. All commits in this table share the date in the heading above (`2026-12-24`).

| SHA | What changed and why |
| --- | --- |
| `e01fba3` | Remove verbose PA#4 runbook and redundant wording before rewriting concise lines. |
| `99a9a46` | Condense team, product, and course header. |
| `c91e783` | Restore concise owner and team roster line. |
| `9864e31` | Point sources of truth to `docs/api/` and `BACKEND.md`. |
| `6efbea9` | State Node 22, Express 4, and PostgreSQL 17 stack concisely. |
| `64d026f` | List approved server packages and integer VND rule. |
| `5c957e1` | Keep `env.js` `JWT_SECRET` and `clock.js` `APP_NOW` rules. |
| `72935f8` | Retain single error handler and no stack trace rule. |
| `5229ecd` | Add shared commands section heading. |
| `61289ae` | Document both root and server locked install commands. |
| `8c011c1` | List exact root format, lint, and test gate commands. |
| `9191d20` | Point PA#4 server runbook commands to `BACKEND.md`. |
| `a7e1655` | Condense ownership, identity, branch, and review rules. |
| `2231785` | Require commit bodies explaining *why* alongside test-first rule (PR #50 review follow-up on subject-only commits). |
| `114e280` | Retain contract-first update requirement. |
| `7c3ecd5` | Retain one-line-per-commit `AGENTS.md` rule. |
| `d2c720c` | Block `*.env` files in Never list matching `.githooks/pre-commit` (triggered by Diệp's hook fix `d011ff9`). |
| `e032a13` | Condense CORS, SQL parameterization, and JWT verification rules. |
| `2291287` | Keep anti-weakening rule for tests, contracts, lint, and CI (PA#5 anti-weakening team decision). |
| `de8a616` | Retain dependency approval and no-install-script rule. |
| `3abc059` | Condense sandbox payment and upload validation rules. |
| `d2d7242` | Condense schema, `docs/pa1/`, and git authorization guards. |
| `42c363b` | Retain English-only repository language rule. |
| `9f528d4` | Retain diff inspection and honest pending-check rule. |
| `2b03ab5` | Condense PA#5 evidence preservation and tracking rule. |

#### Five minor items condensed or omitted during the trim (for Kiên to consider restoring, 1 line per commit)

1. **Test naming by rule ID** (`4dd2007` omitted in `2291287`): `d5ff7f2` required prefixing rule tests with their rule ID (e.g., `R3`, `S2`); `2b03ab5` kept the `.skip`/`.only`/`todo` ban but dropped the naming convention.
2. **Upload size limit and server-generated filename** (`0cbd78a` condensed in `3abc059`): `d5ff7f2` explicitly required enforcing the upload size limit and storing files under server-generated names inside `UPLOAD_DIR`; `2b03ab5` kept only `(check magic bytes, save in UPLOAD_DIR)`.
3. **Request validation** (`2e18cd4` condensed in `72935f8`): `d5ff7f2` required validating request fields alongside the single error handler; `2b03ab5` kept the single error handler and no-stack-trace rule without explicitly mentioning request validation.
4. **No backdating or reconstructing commits** (`6e7ebdb`, `73fc763` omitted in `2231785` and `2b03ab5`): `d5ff7f2` explicitly forbade backdating entries or reconstructing commit sequences afterward; `2b03ab5` kept `checkpoint before each request` and `no history rewrite` only.
5. **`.env.example` containing placeholders only** (`e73fcae` condensed in `d2c720c`): `d5ff7f2` explicitly required `.env.example` to contain placeholders only; `2b03ab5` exempted `.env.example` from the blocked file list without stating that placeholders-only rule. (Task 10 by Uyên completed the separate `server/.env.example` audit in PR #53, `5fe4e33`, merged at `803d371`, complementing this optional 1-line restoration.)

### PA#5 — Task 16 (O5) SMTP rule addition (1 commit, 2026-12-27, Trung Kien)

| SHA | Date | Author | What changed and why |
| --- | --- | --- | --- |
| `dca0815` | 2026-12-27 | Trung Kien | Add Never-list rule forbidding `npm run reminders` against a real SMTP server (use a local catcher such as Mailpit), closing the PA#5 Task 16 (O5) gap noted in Section 6. |

## 5. Self-review

This section documents **4 verified incidents across 4 milestones** (plus 1 optional PA#4 TDD scaffold retirement), including **2 core incidents caught by automated gates** (the headless Chromium CDP QA suite in Incident 2 and `npm run lint` in Incident 4; plus `npm test` TDD reproduction in Incident 3 and the optional Incident 5 sequence). Every commit SHA below has been verified in the repository.

### 1. PA#2 — W3C `aria-label` validation error on `booking.html`

- **Milestone:** PA#2 (static HTML/CSS prototype).
- **What the assistant produced:** Antigravity (`Gemini 3.8 Flash`, `AI-LOG.md` Entry 8) retained `aria-label="Tài khoản khách hàng đang đăng nhập"` directly on a generic `<div class="user-badge">` without a non-generic ARIA role.
- **Symptom / what went wrong:** W3C Nu HTML validation reported an error on `booking.html` because `aria-label` was placed on a generic `<div>` without a corresponding role.
- **Root cause:** `aria-label` is prohibited on generic `<div>` elements without a role that supports naming (HTML-ARIA).
- **How it was caught:** Manual W3C Nu HTML validator check via file upload (not an automated CI gate at PA#2).
- **Verified SHAs:** Fix `4b619fe` (`booking.html` adds `role="group"` alongside `aria-label`, plus validator screenshot evidence) → rule `c135b92`.
- **Resulting rule / prevention:** Added `AGENTS.md` line in `c135b92`: *"When changing HTML semantics, run the W3C Nu validator on the rendered markup and check accessible names."*

### 2. PA#3 — Stuck `isInitializing` state and stale `401` session overwrite

- **Milestone:** PA#3 (React front end).
- **What the assistant produced:** Antigravity (`Gemini 4 Hydrogen` & `Claude Sonnet 4.6`, `AI-LOG.md` Entry 19) initially shipped `185a8be` gating `setIsInitializing(false)` inside `verifyCurrentSession()`'s `finally` block on `authEpoch.current === epochAtStart`, and left `unauthorizedHandler` unguarded against stale `401` responses from an older/cleared token.
- **Symptom / what went wrong:** When `/api/auth/me` returned `401` for a tampered token, `clearAuth()` incremented `authEpoch.current` before `finally` ran, causing `finally` to skip `setIsInitializing(false)` and leaving `ProtectedRoute` stuck on `/staff/jobs` (`LoadingState`) instead of redirecting to `/login`; stale `401`s could also clear a newer active session.
- **Root cause:** `clearAuth()` and `login()` in `client/src/context/AuthContext.jsx` did not reset `isInitializing` to `false`, and `apiFetch` in `client/src/api/client.js` invoked `unauthorizedHandler` without checking whether the failing request's `activeToken` still matched `getStoredSession()?.token`.
- **How it was caught:** The initial PR #5 async race condition was flagged by Diệp's review; the `isInitializing` hang after first fix `185a8be` was caught by the **automated headless Chromium CDP QA suite** (tampered-token `401` redirect assertion timed out on `/staff/jobs`; `AI-LOG.md` Entry 19).
- **Verified SHAs:** First fix attempt `185a8be` → final fix `697f42d` (resets `isInitializing` in `clearAuth()`/`login()`, guards `unauthorizedHandler` on `(!activeToken || getStoredSession()?.token === activeToken)`, and rebuilds `client/dist`) → rule `e90ac2b`.
- **Resulting rule / prevention:** Added `AGENTS.md` line in `e90ac2b`: *"For client auth changes, verify direct-route recovery from a `401` and that stale responses cannot overwrite a newer session."*

### 3. PA#4 — Out-of-range SMTP port accepted before reminder dispatch

- **Milestone:** PA#4 (back end, rule R9).
- **What the assistant produced:** Claude Code (`Claude Sonnet 5.5`, `AI-LOG.md` `A43-task22`) originally wrote `server/scripts/reminders.js` checking only `Number.isInteger(config.port)` without range bounds.
- **Symptom / what went wrong:** Out-of-range `SMTP_PORT` values outside `1–65535` (such as `0`, `65536`, or `70000`) passed config validation and exited `0` when no reminder was due.
- **Root cause:** Missing range bounds check (`port >= 1 && port <= 65535`) in `main()` of `server/scripts/reminders.js`.
- **How it was caught:** **Caught first by Diệp's PR #40 review** (`AI-LOG.md` `A46-task22`), then reproduced with a failing TDD test in `npm test` (`d234aae`) before fix `15d35c6`.
- **Verified SHAs:** Failing test `d234aae` (`server/test/r9-reminders.test.js`) → fix `15d35c6` (`server/scripts/reminders.js` enforces `config.port >= 1 && config.port <= 65535` and logs the valid range before returning exit code `1`).
- **Resulting rule / prevention:** **No new `AGENTS.md` rule was needed** — bounds checking is already covered by existing config/input validation expectations and is locked in by the regression test in `server/test/r9-reminders.test.js`, which runs on every `npm test` execution locally and in CI.

### 4. PA#5 — Four ESLint errors on initial linter rollout

- **Milestone:** PA#5 (harness gates and CI).
- **What the assistant produced:** Originating commits across PA#3–PA#4 introduced four bindings/effect issues that predated ESLint: `client/src/App.jsx` (`d14ea10`, unused `RoutePlaceholder` import), `client/src/components/admin/ClashCheckPanel.jsx` (`a398ff9`, `useEffect` depending only on `[schedule]` while referencing derived arrays declared outside the effect), `server/src/routes/conversations.js` (`e96e2dd`, unused destructured `_proposals`), and `server/test/vnpay.test.js` (`0bf692b`, unused destructured `ignored`).
- **Symptom / what went wrong:** `npm run lint` failed at `d5ff7f2` with `4` errors (`no-unused-vars` and `react-hooks/exhaustive-deps`) across those 4 files.
- **Root cause:** The codebase predated the ESLint gate introduced in `2b0e7ee`, so unused bindings and missing hook dependencies had gone unnoticed; specifically, in `ClashCheckPanel.jsx`, the `useEffect` dependency array was `[schedule]` while its body read derived arrays (`makeupStaff`, `photographers`, `rooms`) declared outside the effect, triggering `react-hooks/exhaustive-deps`.
- **How it was caught:** **Automated gate `npm run lint`** (local run at `d5ff7f2`; `AI-LOG.md` `A4` and `A7` — CI run `51253176499` failed earlier on the formatter step and did not reach lint).
- **Verified SHAs:** Red baseline at `d5ff7f2` → fix `d390aa1` (removed unused import, moved `dayStaff`/`dayRooms` derivation inside `useEffect` from `schedule.data`, and used shallow copy + `delete` instead of unused rest-destructuring bindings — zero `eslint-disable` comments).
- **Resulting rule / prevention:** **No separate style rule was needed** — ESLint in `.githooks/pre-commit` (staged JS/JSX/MJS) and `.github/workflows/ci.yml` on every push and PR, paired with the anti-weakening rule in `AGENTS.md` (`5dc7c9b` / `2291287`), is sufficient to keep these defects out.

### 5. PA#4 (optional) — Superseded reminders skeleton test retired during R9 TDD

- **Milestone:** PA#4 (back end, rule R9).
- **What the assistant produced:** During TDD implementation of R9 reminders (`AI-LOG.md` `A43-task22`, Claude Code / `Claude Sonnet 5.5`), the old PA#4 scaffold test in `server/test/mail.test.js` (`R9 reminders skeleton accepts argv and exits with code 0`) was deliberately retired in its own commit before implementing real dispatch.
- **Symptom / what went wrong:** Not an accidental production defect — the stub test asserted that `main([])` returned `0` synchronously as a placeholder, which became incompatible with real async dispatch and SMTP config validation.
- **Root cause:** The earlier scaffold test locked in the placeholder exit code before real behavior existed.
- **How it was caught:** Deliberate TDD red-green sequence with `npm test` — retiring the superseded stub in its own commit (`cf8f760`) before `a2c17a2` kept the change auditable and distinct from weakening active coverage.
- **Verified SHAs:** Failing R9 test `99f413c` (`server/test/r9-reminders.test.js`) → retired superseded skeleton test `cf8f760` (`server/test/mail.test.js`) → implementation `a2c17a2` (`npm run reminders`, `GET /api/reminders`, `server/src/services/reminder.js`).
- **Resulting rule / prevention:** **No new `AGENTS.md` rule was needed** — separating test retirement (`cf8f760`) already aligns with the existing `AGENTS.md` test-diff inspection and anti-weakening rules.

## 6. Human gates

"Who ran it" separates the person from the assistant working for that person. Git records a configured identity and GitHub records an account; neither shows which of the two typed a command. `AI-LOG.md` is cited where it does.

| Step | Why one command cannot undo it | Who ran it | Where it is recorded |
| --- | --- | --- | --- |
| Database reset (`npm run seed`; `npm test` also resets) | `server/db/schema.sql` drops the tables; rows added since the last seed are gone. | **Not kept for humans.** Assistants ran it on disposable databases (`AI-LOG.md` `A13-task8`, Codex for Kiên; `A24-task16-impl`, Antigravity for Diệp). CI tests use a throwaway `postgres:17` service. | `BACKEND.md` sections 2 and 5.4 (record committed by Uyên, `92a5b63`). Only instructions protect a real database (`AGENTS.md` local-database rule, "disposable" in `BACKEND.md`); neither `seed.js` nor the test helpers check what `DATABASE_URL` points to. |
| Schema migration | An applied migration would need a written reverse step. | **Never happened.** The repository has no migration files. | `AGENTS.md` Never list: no schema change outside `server/db/schema.sql`. |
| Merging into `main` | The merge is public at once; taking it back needs a revert commit. | PA#5: PR #50 and #52 by account `tkien-ngdinh` (Kiên), PR #51 by `nguyenthanhhauyen` (Uyên). All three accounts merged pull requests in PA#3 and PA#4 (for example Diệp's account, #47 `64e1412` and #49 `a32a6da`). Codex merged PR #19 at Kiên's request (`A20`). | GitHub pull requests and merge commits `d8c647c`, `9424014`, `d0196aa`, `cb40bb1` (PR #19). `AGENTS.md` Never list requires explicit authorization (`d2d7242`). |
| Pushing directly to `main`, including force-push | A force-push replaces shared history. | Direct pushes: 22 by all three accounts in PA#2 and early PA#3 (2026-11-06 to 2026-11-24); later, Uyên's account (`e27081e`, 2026-12-02) and Diệp's (`374f01c`, committed 2026-12-21, pushed 2026-12-23). Force-pushes: Uyên's account (2026-11-07), Diệp's (2026-11-08), Kiên's (2026-11-24, run by Antigravity, `AI-LOG.md` PA#3 Entry 1). | GitHub activity log for `main`. **Enforced since 2026-12-27 (PA#5 Task 16 / O1):** active repository ruleset [`main-protection`](https://github.com/tkien-ngdinh/DUKStudio/rules/30588167) (ID `30588167`, `bypass_actors: []`, `current_user_can_bypass: never`) blocks deletion and force-push, requires a pull request with merge commit only (`0` required approving reviews so remaining PRs merge normally), and requires the GitHub Actions `gates` status check. |
| Reminder mail to a real address | A delivered message cannot be recalled. | **No send to a real address is recorded.** Recorded sends used a local capture (`A43-task22`, `A52-task29-vnpay-sandbox`); seeded accounts end in `@gradstudio.test`. | `BACKEND.md` names a local catcher for `SMTP_HOST`. `AGENTS.md` Never list forbids running `npm run reminders` against a real SMTP server (`dca0815`, PA#5 Task 16 / O5). No code-level check stops another SMTP server. |
| Payment outside the VNPay sandbox | Returning money needs a refund through the gateway. | **None recorded.** Sandbox only: Uyên's first test transaction (`A14-task5`, as reported by Uyên); successful 30% and 70% payments run by Codex for Kiên (`A53-task29-live-payments`). | `AGENTS.md` Never list (`3abc059`). `client/src/utils/payments.js` redirects only to the two sandbox hosts (`82170a1`). The server does not check `VNP_URL`. |

### Work not delegated to the assistant

**Writing other members' `AI-LOG.md` entries.** While Uyên was preparing `FRONTEND.md` with Claude Code, merging in the entries of Kiên and Diệp and the PA#2 section was rejected: they were not in the file, and the assistant must not write them for their owners. The three logs were joined by hand. Recorded in `AI-LOG.md`, PA#3 Entry 46 ("FRONTEND.md: routes, decisions, libraries and open items"), under **Rejected**.

### Safeguards and their limits

- **Merge method.** The repository allows merge commits only (`allow_merge_commit=true`, `allow_squash_merge=false`, `allow_rebase_merge=false`; checked 2026-12-25). This keeps individual commits through a pull request.
- **Branch ruleset (`main-protection`, ID `30588167`).** Enabled on `2026-12-27` (PA#5 Task 16 / O1) on `refs/heads/main` with `enforcement: active`, `bypass_actors: []`, and `current_user_can_bypass: never`. It blocks branch deletion and non-fast-forward force-pushes, requires pull requests with `allowed_merge_methods: ["merge"]` and `required_approving_review_count: 0` (GitHub also enabled its default `require_extra_approval_for_unattributed_changes: true`), and requires the `gates` status check from GitHub Actions (`integration_id: 15368`, `strict_required_status_checks_policy: false`). Limits:
  - `required_approving_review_count: 0` intentionally avoids blocking the remaining team PRs; peer review remains a team convention (`Kiên -> Diệp -> Uyên -> Kiên`), not a ruleset gate;
  - `refs/tags/*` is outside this branch ruleset so `git tag final` can still be pushed in Task 18.
- **Pre-commit hook** (`.githooks/pre-commit`). It rejects staged `.env`, `.env.*`, `*.env`, `marking.env`, `*.pem` and `*.key` in any letter case (`*.env.example` is allowed), and exits `1` when staged source files need Prettier or ESLint and the local tool is missing. Limits:
  - it runs only in a clone where `git config core.hooksPath .githooks` was set;
  - `git commit --no-verify` still skips it locally;
  - it matches file names, not content, so a key pasted into source or `*.env.example` passes.
- **CI secret-file check** (`.github/workflows/ci.yml`, step in the required `gates` job). It applies the same name list to every tracked file, so a commit made without the hook or with `--no-verify` fails CI and `main-protection` blocks its merge. Limits:
  - it runs after the push, so a real secret is already published on GitHub and must be rotated;
  - it checks the files tracked in the checked-out commit, not earlier commits, so a file added and then deleted on the same branch passes;
  - it matches file names, not content.

### Secret history

Scanned on 2026-12-25, after fetching all 52 pull request heads:

- `git log --all --name-only --format=` filtered for `.env`, `*.env`, `marking.env`, `*.pem` and `*.key` paths lists only `server/.env.example`.
- A pattern scan of every local blob, commit and tag object (595 commits, including the fetched pull request heads) found no private key block and no AWS, GitHub, Google, Slack or `sk-` token.
- Assigned secret variables and database URLs with a password appear only in CI, test and documentation files (disposable or placeholder values).
- The VNPay terminal code and hash secret, and the local `JWT_SECRET` and `DATABASE_URL`, appear in none of those objects (the values were read from the local `marking.env` and `server/.env` and compared without printing them).
- `server/.env.example` has no active values; its six non-secret example values are commented out, and `BACKEND.md` section 2 says which to uncomment.

### PA#4 tag

Tag `pa4` (annotated by Diệp, 2026-12-23) points to `374f01c`. The `.git/HEAD` inside the PA#4 ZIP was `a32a6da`, as recorded in `AI-LOG.md` (`## PA#5`, `A4`), which also records that the ZIP's `BACKEND.md` matches `374f01c`. The two commits differ by one line of `BACKEND.md`. The tag is left unchanged.

## 7. What we would change

On our next project, the first gate we would set up is the **formatter check (`npm run format:check`) running in CI** (paired with a scoped `.gitattributes` LF rule from commit 1). Adding formatting late in PA#5 immediately broke CI run `51253176499` on `102` files and exposed a `105`-file CRLF mismatch on Windows checkouts, forcing a noisy bulk reformat commit (`fbfcb39`) that blocked lint and tests from running until it was fixed. Putting the formatter gate in CI before the first feature commit keeps every pull request diff focused on real logic, avoids cross-OS line-ending churn, and catches format errors early while they are still small.

## 8. PA#6 W2 & W3 evidence quick-reference (STT 7)

Prepared on **2026-12-30** against the frozen PA#6 demo code (`bbd7a8c`) and `main` docs head (`a7691dd`). All `149` pre-existing 7-hex SHAs in sections 1–7 were verified present in Git (`0` missing).

| Row | Evidence (SHA / file / line) | Live check command / CI link | Honest caveat |
| --- | --- | --- | --- |
| **W2.1** — Green CI on demo commit | `bbd7a8c` (frozen code) and `a7691dd` (PR #66 docs merge); `git diff --stat bbd7a8c a7691dd` is empty on code, tests, contracts, and gate configs | [`52512828728`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52512828728) (`bbd7a8c`), [`52705705835`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52705705835) (`a7691dd`) — both Node 22 + PG 17, `33` files guarded, `208/208` pass, `0` skipped/todo/cancelled | Docs-only follow-up PRs keep application code identical to `bbd7a8c`. |
| **W2.2** — Red check from assistant code → green fix | CI red at `d5ff7f2` (Prettier, `102` files) → `d390aa1` (lint fix, 4 files, `0` `eslint-disable` comments in diff) → `fbfcb39` (Prettier, `102` files). TDD pairs (`server/test` untouched between test and fix): S2 `f9392c7` → `34d5206`, R9 port `d234aae` → `15d35c6`, R9 reschedule `db22e65` → `3f4b8bc` | Red push [`51253176499`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253176499), red PR [`51253197167`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253197167) → green [`51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004); `git diff --stat d234aae 15d35c6 -- server/test` and `db22e65 3f4b8bc -- server/test` | Red CI `51253176499` stopped at formatter (steps 8–9 skipped); the 4 ESLint errors were caught locally (`AI-LOG.md` `A4`, `A7`). |
| **W2.3** — Rule + automated test-weakening guard | `AGENTS.md:28` & `:38`; `tools/check-no-skipped-tests.mjs` (`e437ad1`, hardened `d3bd153`); `package.json:9,11`; `.github/workflows/ci.yml:87-100`; `.githooks/pre-commit:45-48,61-67,121-138` | `npm run test:guard`; [`52398746232`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52398746232) & [`52398751857`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52398751857) (PR #63) | Guard blocks skip/focus/todo markers and summary counts, not edited/deleted assertions; inspect `git diff -- server/test` manually. |
| **W3.1** — Project-specific `AGENTS.md` | `AGENTS.md` (`41` lines, `100` commits from `37988ec` to `dca0815`): GradStudio stack, 7 approved packages, integer VND, `env.js`/`clock.js`, Never list | `(git log --follow --oneline -- AGENTS.md \| Measure-Object).Count` | `AGENTS.md:16` still lists 3 PA#5 core gates without `test:guard` (left untouched during STT 7). |
| **W3.2** — `AGENTS.md` commit after an incident | `c135b92` (W3C Nu check after `4b619fe`), `e90ac2b` (`401`/stale session check after `697f42d`), `d2c720c` (`*.env` after `d011ff9`), `2231785` (commit bodies *why* after PR #50), `dca0815` (no real SMTP) | `git show -U0 c135b92 -- AGENTS.md` and `git show -U0 e90ac2b -- AGENTS.md` | Each commit edits exactly 1 nonblank line (`1 insertion(+)`). |
| **W3.3** — Rule changing a later concrete outcome | **Primary:** `AGENTS.md:28` (`b4544c7` → `2291287`) in PA#6 PR #64 (`AI-LOG.md` `A4-pa6-stt3`, merged `8df9311`, [`52467375243`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/52467375243)): initial `sent_at`-clearing draft broke R7 test `server/test/r7-reschedule-cancel.test.js:651` (*`sent reminder preservation`*); rejected in favor of `db22e65` (`server/test/r9-reminders.test.js:447`) → `3f4b8bc`.<br>**Backups:** `c135b92` (`vnu.jar 26.12.22` checks in `A5-pa6-stt3-review` and `A26-pa6-stt4-live-evidence`); `2231785` (commit bodies on `e437ad1`, `d3bd153`, `db22e65`, `3f4b8bc`, `3e5300a`, `ec11856`, `c22f60b`). | `git show -U0 b4544c7 -- AGENTS.md`; `git show --stat db22e65 3f4b8bc`; `git log -1 --format="%h %s%n%b" 3e5300a` | Primary rejected draft was never committed (evidence is `A4-pa6-stt3` *Rejected* + empty existing-test diff). Backup `2231785` had 3 earlier PR #64 commits without bodies (`49bce76`, `db403dd`, `8068d92`). |
