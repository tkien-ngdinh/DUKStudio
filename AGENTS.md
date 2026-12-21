# DUKStudio PA#5 - GradStudio Harness and Assistant Rules

Team project name: **DUKStudio**. Product name displayed on pages: **GradStudio**.  
Course: **CSC13008 Web Application Development**, HCMUS (HK1 2026–2027).  
Teacher's brief: "GradStudio — final project brief" (screens in `docs/pa1/`, never edit that directory).
- Assignment: PA#5. Maintain the GradStudio harness and dossier described in the PA5 rubric.
- AGENTS.md owner: Nguyễn Đình Trung Kiên (24120195); coordinate edits with the owner before changing this file.
- Team: Nguyễn Đình Trung Kiên (24120195), Nguyễn Thanh Hạ Uyên (24120243), Dương Thị Bích Diệp (24120247).

## Scope and sources of truth
- Implement the endpoints in docs/api/README.md and the detailed docs/api/ contracts; preserve the existing client API surface and relative /api requests.
- Enforce the GradStudio brief's rules R1-R9 and security checks S1-S5 on the server; use the official PA4 rubric and BACKEND.md for acceptance checks.

## Server stack and configuration
- Use React and Vite in `client/`.
- Use Node.js 22, CommonJS and Express 4 in server/; mount the API under /api and keep app construction separate from the listening entry point.
- Use local PostgreSQL 17 through DATABASE_URL only; do not use a cloud database or commit a database file.
- Approved server libraries: express, pg, jsonwebtoken, bcryptjs, zod, multer and nodemailer; commit package.json and package-lock.json.
- Store and calculate money as integer VND; do not use floating-point currency amounts.
- Only server/src/config/env.js reads process.env; fail clearly when JWT_SECRET is absent or blank, with no hardcoded fallback.
- Use one application error handler and the docs/api/ error shape; validate request fields and never expose a stack trace in a response.
- Use server/src/config/clock.js for application time from APP_NOW; interpret an offset-free story timestamp as Vietnam time (UTC+07:00).

## Ownership and Git workflow
- Respect the task sheet's file owners; coordinate shared-file edits and keep each resource or rule independently reviewable.
- Verify git config user.name and user.email before committing; use the actual contributor's identity and describe authorized agent execution honestly.
- Use team branches kien/..., diep/... and uyen/... for new work; do not rename existing branches or rewrite shared history to impose this convention.
- Follow the cross-review cycle Kiên -> Diệp -> Uyên -> Kiên; a review request is not an approval or permission to merge.
- When a contract change is necessary, update the relevant docs/api/ file and its ## Changes entry in a separate reviewed commit before implementation.
- For each rule: write its test, demonstrate the intended failure, commit that test, then implement and rerun the same test unchanged.
- Keep at least one focused commit per resource or rule with a descriptive English message; examples are test(R3): ..., feat(R3): ..., docs(api): ... and log: ....
- Before each new implementation request to the agent, checkpoint the existing work so the next response has its own inspectable diff; never reconstruct that sequence afterward.
- Add each new nonblank AGENTS.md line in a separate commit, checking and committing that line before introducing the next; keep removal of obsolete rules separate.

## Never list
- NEVER commit .env files, real credentials or marking.env; .env.example must contain placeholders only.
- NEVER call cors() without restrictive options or allow every origin; prefer the Vite proxy, or explicitly allow the origin configured by CORS_ORIGIN.
- NEVER interpolate or concatenate request data into SQL; use query parameters and allowlists for dynamic sort or filter identifiers.
- NEVER use jwt.decode to authenticate; verify tokens with jwt.verify and algorithms: ['HS256'] before trusting identity or role claims.
- NEVER edit, skip or weaken an established test merely to make it pass; stop and report a genuine test discrepancy separately.
- NEVER disable lint rules, exclude source files or make a CI check non-blocking merely to turn a failing gate green.
- Name each rule test with its rule ID prefix, such as R3 or S2; never commit tests containing .skip, .only or todo.
- NEVER modify the API contract or seed merely to make a check pass; stop, report the discrepancy and obtain an independently reviewed correction.
- NEVER add a package with an installation script; the backend must install and work with npm ci --ignore-scripts.
- NEVER call a payment gateway outside its sandbox; use only the sandbox hosts documented in BACKEND.md.
- NEVER trust upload names or client-declared MIME types as content validation; check magic bytes, enforce the size limit and store files under server-generated names inside UPLOAD_DIR.
- NEVER let an agent run git commit automatically: prepare the diff for the contributor unless the requester explicitly authorizes commits for the current work; push and merge require their own authorization.
- NEVER change the database schema outside server/db/schema.sql; seed scripts must use that canonical schema.
- NEVER add dependencies without explicit team approval; keep the existing approved package choices unless a change is authorized.
- NEVER use a language other than English in documentation, rules, code comments, commit messages or assistant responses; proper names and exact contract/UI literals remain unchanged.

## Completion and handover checks
- Use the same approved gate commands locally and in CI, and keep `AGENTS.md` and `HARNESS.md` aligned.
- When changing HTML semantics, run the W3C Nu validator on the rendered markup and check accessible names.
- For client auth changes, verify direct-route recovery from a `401` and that stale responses cannot overwrite a newer session.
- Provide and document npm start, npm run seed and npm run reminders in server/; report missing commands as pending rather than claiming they already work.
- From a clean server/ dependency state on Node 22, run npm ci --ignore-scripts and verify that the approved packages work without install hooks.
- Run npm test in server/ against the test DATABASE_URL with the documented offline setup; tests create their own state and must not depend on previous test runs.
- Run npm run seed on an empty database and again on the seeded database; confirm both runs produce the same intended starting state.
- Run node tools/contract-check.mjs --base http://localhost:3001 against a freshly seeded real server; investigate every failure against docs/api/.
- Run the applicable BACKEND.md checks, including rule failures and security checks, and record the commands, environment, outcomes and remaining gaps.
- Inspect git diff -- server/test after agent work and the staged paths before every commit; reject unrelated changes and any unauthorized test weakening.
- Treat these commands as acceptance requirements, not proof they already passed; if prerequisites are missing, report the check as pending rather than complete.

## Evidence and private working records
- Preserve the submitted PA2/PA3 entries in root AI-LOG.md and append new PA4 work under ## PA#4; never rewrite submitted history or retarget pa3 without explicit authorization.
- Keep active AI-LOG.md and brief.md at the repository root; record each task on the day it is performed and commit each new log entry separately that day, with tool, model, actual checks and commit evidence.
- Keep required submission evidence trackable; never ignore AI-LOG.md, brief.md or SELF_ASSESSMENT_REPORT.md, publish an outdated report, backdate entries or manufacture missing historical commits.
- Keep private plans, temporary diagnostics, course PDFs and credentials outside commits; verify the requested evidence is included when preparing the submission ZIP.
