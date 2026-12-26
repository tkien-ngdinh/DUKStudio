# DUKStudio PA#5 - GradStudio Harness and Assistant Rules

Team: **DUKStudio** | Product: **GradStudio** | Course: **CSC13008** (HCMUS, HK1 2026–2027).
Owner (`AGENTS.md`): Nguyễn Đình Trung Kiên (24120195). Members: Kiên (24120195), Nguyễn Thanh Hạ Uyên (24120243), Dương Thị Bích Diệp (24120247).
Sources of truth: `docs/api/` (preserve relative `/api`), `BACKEND.md` (PA#4 runbook, R1–R9, S1–S5), and `docs/pa1/` (read-only).

## Server stack and configuration
- Use React and Vite in `client/`.
- Use Node.js 22, CommonJS, Express 4 (`/api`), and local PostgreSQL 17 (`DATABASE_URL`; no cloud/committed DB) in `server/`; keep app setup separate from listening.
- Approved server packages: `express`, `pg`, `jsonwebtoken`, `bcryptjs`, `zod`, `multer`, `nodemailer` (commit lockfiles). Store money as integer VND.
- Read `process.env` only in `server/src/config/env.js` (require `JWT_SECRET`, no fallback); read time via `server/src/config/clock.js`/`APP_NOW` (UTC+07:00).
- Use one error handler matching `docs/api/`; never expose stack traces.

## Shared commands (repo root)
- Install from lockfiles: `npm ci --ignore-scripts` and `npm --prefix server ci --ignore-scripts`.
- Gates (CI and `HARNESS.md`): `npm run format:check`, `npm run lint`, and `npm test` (with test `DATABASE_URL`).
- Server runbook (`npm start`, `npm run seed`, `npm run reminders`, `contract-check.mjs`): follow `BACKEND.md`.

## Ownership and Git workflow
- Respect task owners, verify git identity, use `kien/...`, `diep/...`, `uyen/...` branches (no history rewrite), and follow `Kiên -> Diệp -> Uyên -> Kiên` review.
- Use test-first for rules (failing test commit, then fix), focused English commits explaining *why*, and checkpoint before each request.
- Update `docs/api/` and `## Changes` in a separate reviewed commit before changing API behavior.
- Add each new nonblank `AGENTS.md` line in a separate commit; keep removals of obsolete rules separate.

## Never list
- NEVER commit `.env`, `*.env` (except `.env.example`), `marking.env`, keys, or real credentials.
- NEVER use wildcard `cors()`, interpolate SQL, or call `jwt.decode` for auth (verify with `jwt.verify`, `HS256`).
- NEVER edit, `.skip`/`.only`/`todo`, or weaken tests, contracts, seeds, lint rules, or CI checks to go green.
- NEVER add dependencies without team approval or packages with install scripts.
- NEVER call payment gateways outside the documented sandbox or trust upload filenames/MIME types (check magic bytes, save in `UPLOAD_DIR`).
- NEVER run `npm run reminders` against a real SMTP server (use a local catcher such as Mailpit).
- NEVER modify schema outside `server/db/schema.sql`, edit `docs/pa1/`, or auto-run `git commit`/push/merge without explicit authorization.
- NEVER write docs, comments, commit messages, or assistant replies in a language other than English (exact names/literals excepted).

## Completion and handover checks
- When changing HTML semantics, run the W3C Nu validator on the rendered markup and check accessible names.
- For client auth changes, verify direct-route recovery from a `401` and that stale responses cannot overwrite a newer session.
- Inspect `git diff -- server/test` and staged paths before committing; report unrun checks as pending.

## Evidence and private working records
- Preserve submitted PA#2–PA#4 entries in root `AI-LOG.md`; append dated `## PA#5` entries in separate commits and keep `AI-LOG.md`, `brief.md`, and `SELF_ASSESSMENT_REPORT.md` tracked (no private files/PDFs).
