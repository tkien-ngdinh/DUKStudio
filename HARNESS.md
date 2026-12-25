# HARNESS.md — DUKStudio (GradStudio)

Product name: **GradStudio**. Team project name: **DUKStudio**. Course: **CSC13008 Web Application Development** (HCMUS, HK1 2026–2027).

This dossier documents the harness that checks GradStudio across the final build (`client/` and `server/`). Sections 1, 2, 3, and 7 are completed in PA#5 Task 8; sections 4, 5, and 6 remain pending for their assigned owners.

## 1. Team

| Name | Student ID | GradStudio areas worked on |
| --- | --- | --- |
| Nguyễn Đình Trung Kiên | 24120195 | **PA#2 (prototype):** `booking.html` appointment review and deposit screen. **PA#3 (front end):** architecture, mock server (`mock/server.mjs`), auth and roles (G2), staff jobs (G8), admin accounts and settings (G11). **PA#4 (back end):** Express scaffold, PostgreSQL schema/seed (`server/db/schema.sql`, `server/scripts/seed.js`), `env.js`/S2, auth/G2/S4, catalog/schedule/S1, G11, client-to-Express integration, contract-check verification, TDD audit. **PA#5:** `AGENTS.md` rules file and trim, ESLint/CI review and coordination, `HARNESS.md` sections 1, 2, 3, and 7. |
| Nguyễn Thanh Hạ Uyên | 24120243 | **PA#2 (prototype):** `studio.html` studio detail screen. **PA#3 (front end):** admin conversations (G4), clash check (G5), agreement and booking creation (G6), manage bookings (G10). **PA#4 (back end):** VNPay sandbox and SMTP/Mailpit integration, deposit/remaining payment flows (R4, R8, S5/uploads support), reminders CLI and endpoint (R9), `BACKEND.md`, AI-log format/audit. **PA#5:** tracker owner for formatter (Task 3) and pre-commit hook (Task 7), implemented by Diệp in PR #50 (see `AI-LOG.md` `A5`); PR #50 review approval. |
| Dương Thị Bích Diệp | 24120247 | **PA#2 (prototype):** `index.html` landing, services, and chat screen. **PA#3 (front end):** home and catalogue (G1), customer chat and requests (G3), my bookings and deposit (G7), gallery and completion (G9). **PA#4 (back end):** API contract checks, clash check (R1/G5), booking creation and rules (R2, R3, R7), gallery selection and state transitions (R5, R6), ownership checks (S4), staff jobs (G8), sequential proposal IDs. **PA#5:** `pa4` tag, Prettier/ESLint/CI/pre-commit implementation in PR #50, `.gitattributes` LF fix, `*.env` hook guard, lockfile ignore update. |

## 2. The gates

All three automated quality gates run from the repository root with the exact commands listed in `AGENTS.md`, `package.json`, and `.github/workflows/ci.yml`. `npm run check` chains all three in order.

| Gate | What it checks | Tool & config | Command (repo root) | Where it runs | Commit that added it | Red run / commit → green fix |
| --- | --- | --- | --- | --- | --- | --- |
| Formatter | Code style and LF line endings across `client/src/**/*.{js,jsx,css}`, `client/vite.config.js`, `server/{src,scripts,test}/**/*.js`, and `eslint.config.mjs`. Check-only; never auto-writes. Generated files and lockfiles are excluded via `.prettierignore`. | Prettier `^3.4.0` (`.prettierrc.json`, `.prettierignore`, `.gitattributes`) | `npm run format:check` | Pre-commit hook (staged files) & CI (every push on all branches and PRs into `main`) | `9b01f7d` (config); `46424e7` (`format:check` script); `6e57942` (ignore lockfiles); `e5f76cd` (LF endings) | **Red CI:** [run `51253176499`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253176499) (push to `pa5/gates-ci-setup` at `d5ff7f2`) failed on the **formatter** step (`Code style issues found in 102 files`; lint and test steps were skipped). **Green:** `fbfcb39` (changes `102` files) → [run `51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004). *(`102` matches both CI log `51253176499` and `fbfcb39`; the source of `104` written in `AI-LOG.md` `A7` is unrecorded. `A7` is kept unchanged; before `e5f76cd`, Windows CRLF checkouts also reported `105` files.)* |
| Linter | JS/JSX correctness (`no-unused-vars`, `no-undef`, React JSX rules, `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps`) with separate browser, Vite Node-builtin, and CommonJS server scopes; unused `eslint-disable` directives are errors. | ESLint `^9.0.0` (`eslint.config.mjs`, `@eslint/js`, `globals`, `eslint-plugin-react`, `eslint-plugin-react-hooks`) | `npm run lint` | Pre-commit hook (staged JS/JSX/MJS) & CI (every push on all branches and PRs into `main`) | `2b0e7ee` (config); `46424e7` (`lint` script) | **Red local:** `npm run lint` at `d5ff7f2` reported `4` errors (`no-unused-vars` and `react-hooks/exhaustive-deps` across 4 files; verified in `AI-LOG.md` `A4` and `A7` — CI run `51253176499` did **not** reach lint because the formatter failed first). **Green:** `d390aa1` fixed all 4 errors without adding `eslint-disable` comments (`client/src/App.jsx`, `client/src/components/admin/ClashCheckPanel.jsx`, `server/src/routes/conversations.js`, `server/test/vnpay.test.js`), confirmed clean at `fbfcb39` and later CI runs. |
| Tests | Node.js built-in test runner against a real disposable PostgreSQL 17 database (`32` `*.test.js` files under `server/test/`, serial `--test-concurrency=1`), covering PA#4 contract, rules R1–R9, and security checks S1–S5 without external service calls (cached locked install verified in `AI-LOG.md` `A5`). Zero `.skip`, `.only`, or `.todo` markers in `server/test/`. | Node.js 22 test runner (`node --test`) + PostgreSQL 17 (`server/package.json`) | `npm test` (delegates to `npm --prefix server test`) | Local on demand & CI (every push on all branches and PRs into `main`) | `be3da18` (`server` `npm test` script; `.env` loading in `f7176a4`; root alias in `46424e7`; first test file `f9392c7`) | **Red → green test-first pairs:** S2 missing `JWT_SECRET` test `f9392c7` → fix `34d5206`; R9 out-of-range SMTP port test `d234aae` → fix `15d35c6`. **Green:** `207/207` passed, `0` failed, `0` skipped, `0` todo on a clean PostgreSQL 17 database in CI ([`51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004), [`51596822692`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51596822692)) and locally on PostgreSQL 17.12 (`AI-LOG.md` `A5`). |
| CI workflow | Runs locked installs (`npm ci --ignore-scripts` and `npm --prefix server ci --ignore-scripts`) and all three gates (`format:check`, `lint`, `test`) on `ubuntu-latest` with Node.js 22 and a `postgres:17` service container. | GitHub Actions (`.github/workflows/ci.yml`) | Runs automatically on every `push` (all branches) and `pull_request` into `main` | GitHub Actions | `5b3de85` | **Red:** [`51253176499`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51253176499) (`d5ff7f2`, failed at formatter step). **Green:** [`51254457004`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51254457004) (`fbfcb39`), [`51534935309`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51534935309) & [`51534940316`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51534940316) (`75a1e05`), and `main` merge commit [`51596822692`](https://github.com/tkien-ngdinh/DUKStudio/actions/runs/51596822692) (`d8c647c`). |
| Pre-commit hook | Blocks staged secret/env files (`.env`, `.env.*`, `*.env`, `marking.env`, `*.pem`, `*.key`; keeps `*.env.example` allowed); checks exact staged index bytes (including paths with spaces) with Prettier and ESLint; exits `1` if local `prettier`/`eslint` binaries are missing. | POSIX shell hook (`.githooks/pre-commit`) | Local `git commit` after enabling `git config core.hooksPath .githooks` | Local pre-commit hook | `9bcef69` (index-byte & space-path fix in `44e951e`; `*.env` fix in `d011ff9`) | **Blocked `git commit` → retry pass:** with `core.hooksPath=.githooks`, staging dummy `marking.env` (`git add -f`) with `HARNESS.md` and running `git commit` exited `1` with `pre-commit: blocked secret or env file(s):` / `  marking.env`. After `git rm --cached marking.env` and deleting the dummy file, retrying `git commit` passed at `9b79ebb` (`exit 0`). Earlier disposable-clone checks (`AI-LOG.md` `A6` & `A8`) also confirmed the hook blocks unformatted staged JS with a formatted working copy, paths with spaces, staged `no-unused-vars`, and `*.env` while allowing `*.env.example`. |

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

Fill in `server/.env` with local/disposable values (do not use real credentials). For example:

```sh
DATABASE_URL=postgresql://postgres:<password>@127.0.0.1:5432/gradstudio_test
JWT_SECRET=<long-random-local-secret>
```

`server/src/config/env.js` is the only module that reads `process.env`.

| Variable in `server/.env.example` | Purpose in setup and tests |
| --- | --- |
| `PORT` | HTTP port for `npm start` (integer `0–65535`, default `3001`). |
| `DATABASE_URL` | Required local PostgreSQL 17 connection URL (use a disposable DB for `npm test`). |
| `JWT_SECRET` | Required long random signing secret; server refuses to start if missing or blank (S2). |
| `APP_NOW` | Application clock timestamp in Vietnam time (`UTC+07:00`), e.g. `2026-10-23T14:00`. |
| `UPLOAD_DIR` | Directory for uploaded preview photos outside `server/src/` (default `./uploads`). |
| `CORS_ORIGIN` | Present in template but unused by `server/src/config/env.js`; no CORS header is emitted because the app uses the Vite proxy (S3). |
| `VNP_TMN_CODE`, `VNP_HASH_SECRET`, `VNP_URL`, `VNP_RETURN_URL` | VNPay **sandbox** values for payment tests and return URL (`http://localhost:4173/thanh-toan/ket-qua`). Use only the documented sandbox host. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Local SMTP catcher settings for reminders (e.g. Mailpit on `127.0.0.1:1025`; user/pass empty locally). |

### Gate commands (run from repository root)

These match `AGENTS.md`, `package.json`, and `.github/workflows/ci.yml` verbatim:

```sh
npm run format:check
npm run lint
npm test
```

To run the full PA#4 server runbook (`npm run seed`, `npm start`, `npm run reminders`, and `contract-check.mjs`), follow [`BACKEND.md`](BACKEND.md).

### GitHub Actions

- Actions page: https://github.com/tkien-ngdinh/DUKStudio/actions
- Workflow definition: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)

## 4. Rules file timeline

*Pending — assigned to Dương Thị Bích Diệp (PA#5 Task 9).*

## 5. Self-review

*Pending — assigned to Dương Thị Bích Diệp (PA#5 Task 9).*

## 6. Human gates

*Pending — assigned to Nguyễn Thanh Hạ Uyên (PA#5 Task 10).*

## 7. What we would change

On our next project, the first gate we would set up is the **formatter check (`npm run format:check`) running in CI** (paired with a scoped `.gitattributes` LF rule from commit 1). Adding formatting late in PA#5 immediately broke CI run `51253176499` on `102` files and exposed a `105`-file CRLF mismatch on Windows checkouts, forcing a noisy bulk reformat commit (`fbfcb39`) that blocked lint and tests from running until it was fixed. Putting the formatter gate in CI before the first feature commit keeps every pull request diff focused on real logic, avoids cross-OS line-ending churn, and ensures later gates (lint and tests) are never masked by style failures.
