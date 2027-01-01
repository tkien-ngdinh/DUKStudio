# PA4 brief - Repository preparation, backend foundation and API contract review

Date: 2026-12-08; updated 2026-12-12 (ICT, Asia/Saigon). Assistant: Codex. Model: GPT-6.2 Sol. Requester: Nguyễn Đình Trung Kiên, 24120195.

## Project and scope

DUKStudio is the team repository for GradStudio, the graduation-photography application. PA3 delivered a React/Vite frontend and a Node mock API. This work prepared that repository for the PA4 backend milestone: verify Git identity, preserve the submitted PA3 source, inspect history for secrets, protect local credentials and remove the obsolete static prototype.

The team consists of Nguyễn Đình Trung Kiên (24120195), Nguyễn Thanh Hạ Uyên (24120243) and Dương Thị Bích Diệp (24120247). During the initial preparation, the requester deferred the team kickoff. That stage did not establish a new team agreement; later tracker changes are not claimed as meeting evidence from this session.

The inputs were the official GradStudio brief and PA3-PA6 rubrics, the existing project rules, API contracts, frontend documentation, previous milestone submissions and the team's progress sheet.

### Work identifiers

The following numbers identify tasks in the team's PA4 tracking sheet. Brief request IDs use B and AI-log IDs use A.

| Tracker item | Meaning and expected outcome |
| --- | --- |
| 1 - Git identity verification | Each member checks their own Git name/email and shares authentic author evidence with the team |
| 2 - Team kickoff | Agree on ownership, commit conventions and cross-review; deferred during this session |
| 3 - Repository preparation | Preserve submitted PA3, inspect history for secrets, update ignore rules and remove the obsolete prototype in separate commits |
| 4 - Team defaults and product-owner check | Record Q1-Q4 in the API contract and BACKEND.md section 9. Check the class-wide decisions and update the contract when applicable |
| 6 - Backend assistant rules (current numbering) | Update AGENTS.md with the PA4 stack, prohibitions, ownership and Git workflow |
| 7 - Server scaffold (current numbering) | Node 22 package, configuration reader and application clock; previously numbered 6 |
| 8 - Database and seed | Define the PostgreSQL schema, connection pool and repeatable seed |
| 9 - Express and authentication foundation | Build the app, shared validation and error handling, and authentication infrastructure |
| 10 - Server setup and test helpers | Document environment variables and provide test setup and commands |
| 11 - PA4 API contract | Align endpoint documentation and examples with the PA4 rubric and review the contract before integration |
| 12 - JWT behavior and tests | Write and commit the failing HTTP tests, then implement and verify signed sessions and role enforcement |
| 13 - Server security checks | Verify S1 SQL safety, S2 secret handling and S3 origin restrictions |
| 16 - Conversation and chat routes | Diệp owns the conversation API, including its status filter |
| 21 - Payment rules | Implement and test signed gateway returns and payment application for R4 and R8, including the remaining balance with its prerequisites |
| 23 - Client integration | Connect the existing client to the real PA4 API, including proposal IDs, payment return and authenticated previews |
| 25 - Fresh-seed contract verification | Run each API document against a freshly seeded Express server, exercise validation cases and record the actual results |
| 27 - Backend documentation | Uyên integrates the rules and checks in BACKEND.md |
| 28 - Rules and checks handoff | Kiên supplies the JWT and S1–S3 evidence and reproduction checks |

The request index below maps all brief sections to their AI-log entries. B4-B8 retain the original tracker number 6 used when the Node 22 scaffold was performed; that work is now tracker item 7. B9 returns to tracker item 3 for Diệp's repository-preparation review. B10-B12 concern the current tracker item 6, the AGENTS.md update, review handoff and corrections. Historical prompts and results are not renumbered retrospectively.

References that identify the work:

- Repository: https://github.com/tkien-ngdinh/DUKStudio
- Preserved PA3 source: https://github.com/tkien-ngdinh/DUKStudio/tree/pa3
- Review and implementation discussion: https://github.com/tkien-ngdinh/DUKStudio/pull/16
- Team progress sheet, used for coordination: https://docs.google.com/spreadsheets/d/1notoPKMu2usG3SHEpCWJMWzQ__B2jPI5qgPeySQx54k/edit#gid=685535778

The repository paths below are paths inside the submitted project. The implementation and checks are described here without requiring access to temporary scripts, personal folders or private planning files.

## Publication and chronology

This PA4 brief and the PA4 section of AI-LOG.md were first committed on 2026-12-09 after the requester authorized publication to address PR #18. Earlier entries were maintained locally. Their dates and prompts describe the actual work stages; this publication does not create earlier same-day Git evidence. No historical commit was backdated or reconstructed. Earlier submitted PA2/PA3 log content remains unchanged.

The earlier local-only instructions below are historical scope decisions. The current policy is to keep active AI-LOG.md and brief.md at the repository root and commit each new log entry separately on the day of the task. Local copies are working mirrors, not a replacement for the committed evidence. The final submission ZIP must include the active root documents.

## Implementation requests

The request index follows the start of each work item. Related review rounds are grouped under their original objective.

| Request | Work | AI-log entry | Resulting source commits |
| --- | --- | --- | --- |
| B1 | Review the project and prepare the execution plan | A1 | None; inspection and planning |
| B2 | Verify identity and prepare the repository | A1, A2 | `7b64c9d`, then `f22e4a5` |
| B3 | Create the review PR and update progress | A3 | None; GitHub and sheet updates |
| B4 | Prepare the backend scaffold and failing S2 test | A4 | None at that stage; implementation prepared |
| B5 | Commit the scaffold and red test; prepare the guard | A5 | `0330fb4`, then `f9392c7` |
| B6 | Commit and verify the configuration guard | A6 | `34d5206` |
| B7 | Publish task 6 for review and update the tracker | A7 | No additional source commit |
| B8 | Mark PR #17 ready and request review | A8 | No additional source commit |
| B9 | Address PR #16's evidence-publication feedback | A9 | `9a9051e`, then `f7e31aa` |
| B10 | Update PA4 assistant rules and commit each added line locally | A10 | `5a36111` cleanup, followed by 48 one-line commits ending at `084292f` |
| B11 | Recheck and publish task 6 for Diệp's review; update progress | A11 | No new commit; publish the verified 49-commit branch at `084292f` |
| B12 | Address Uyên's PR #18 review and publish the PA4 evidence | A12 | Ten one-line rules corrections; existing-evidence baseline `38a59e2`; separate current review entry |
| B13-task8 | Build and verify the repeatable PostgreSQL seed | A13-task8 | `5bba85e` |
| B14 | Review Diệp's API contract and verify corrections | A14 | GitHub comments on PR #19 |
| B13-task5 | Prepare the VNPay sandbox, local mail catcher and marking.env | A13-task5 | None; local setup, no commit by the assistant |
| B15 | Prepare the Express foundation for Tasks 9 and 10 | A15 | Local changes at this stage |
| B16-PR21 | Address verified database review findings | A16-PR21 | `dda4588` |
| B17-PR19 | Address the remaining API contract findings | A17-PR19 | `d8c2ace` |
| B18-PR19 | Resolve the follow-up checker findings | A18-PR19 | `5455ee8` and `1f1a744` |
| B19 | Review the VNPay payment lifecycle and check merge readiness | A19 | GitHub comments on PR #19 |
| B20 | Merge the API contract and close Task 11 | A20 | `cb40bb1` and Task 11 tracker status |
| B21 | Verify the team defaults and product-owner confirmation for Task 4 | A21 | Status verification |
| B22 | Complete the Express foundation, test helpers and JWT behavior for Tasks 9, 10 and 12 | A22 | `be3da18`, `8ad03fb`, `1aa8907`, `c67b72f`, `6c850da`, `5f12cfb`, `f7176a4` |
| B14-task5 | Record the verified results of task 5 | A14-task5 | None; no commit by the assistant |
| B15-task19 | Write the VNPay and mail services test first | A15-task19 | `0bf692b` and `19204ea` (tests), `eeb2613` and `1fe2647` (code); review round `aaba51b`, `fe244fa`, `5895f76`, `5c33626` |
| B23-task16-tests | Write Task 16 chat and conversation tests first (TDD) | A23-task16-tests | `4de9f65` |
| B24-task16-impl | Implement Task 16 chat and conversation routes | A24-task16-impl | `e96e2dd` |
| B27-task14-r1-tests | Write R1 clash check tests first (Phase 1) | A27-task14-r1 | `887e189` |
| B28-task14-r1-impl | Implement R1 clash check service (Phase 2) | A27-task14-r1 | `3cdad8c`, then `3072e1d` and `780a7d4` after the PR #24 review |
| B23 | Verify the first pass of Task 13 | A23 | Working-tree checks on c860224 |
| B27-task13 | Verify S1 against the merged Task 16 route | A27-task13 | S1 e9fb2ff, S2 9b5604a and S3 23a11e8 |
| B28-catalog | Implement the public catalog and verify its S1 service filter | A28-catalog | Verified working-tree changes on 56e6a11 |
| B29-schedule | Implement the Admin daily schedule and verify S1 on the current APIs | A29-schedule | Verified working-tree changes on 56e6a11 |
| B30-task13 | Prepare the PR candidate for Uyên | A30-task13 | Verified working tree on a7bb971 |
| B31-task13 | Address the PR review and check overlap with Diệp | A31-task13 | Local follow-up on 71a533e |
| B32-task13 | Verify compatibility with the booking PR | A32-task13 | 4361636, ad15009, 4c114a1 |
| B32b-task-audit | Audit PA4 endpoint ownership and close STT 23–24 | A32b-task-audit | None; audit and tracker update |
| B57-r2-r3-tests | Set up branch and write R2 booking and R3 pricing tests first | A63-r2-r3-bookings | `562ccc5`, `640db7e`, `be775cb`, `bb5cd79`, `689b490`, `4d2f484`, `b7731a5` |
| B58-r2-r3-impl | Implement bookings routes and run acceptance checks | A63-r2-r3-bookings | `170978e`, `cd90e90` |
| B33-task26 | Implement the G11 Superadmin API | A33-task26 | `b4657ac` (test), then `85664cf` |
| B34-task20 | Implement S5 preview upload and download | A34-task20 | `e1c7faa` (test), then `34ead80` |
| B35-task20 | Fix the PR #32 review of the S5 upload | A35-task20 | `90f2fba` (test), then `f4d6950` |
| B36-task20 | Fix the round 2 review of the S5 upload | A36-task20 | `0c25565` (test), then `ee01137` |
| B54-task17-r7-s4 | Plan, implement, and verify R7 (reschedule/cancel/clash-check) and S4 (ownership, role, and staff jobs API) and address PR #33 review findings | A60-task17-r7-s4 | `edc167d`, `ee88e4b`, `3690733`, `04fb6b8`, `a2ba4a3`, `d206364`, `3e40297`, `92181b0`, `34dba6e`, `7884737` (merged in `cbe8d93`) |
| B37-task18 | Implement R5 gallery photo selection and the R6 booking state machine | A37-task18 | `00c0b76`; R5 `6f0ae89`, `0668158`; R6 `f5e9e75`, `0dc9a22`; review `f2caede`, `051f896` |
| B38-task21a | R4 and R8 deposit checkout and VNPay return | A38-task21a | `faf003f` and `0f8477a` (tests), then `c057631` and `ec1a651` |
| B39-task28a | Connect Batch 1 client screens (G1–G6, G10–G11) to the real PA#4 API | A40-task28a | `6c62939` |
| B40-task28a-review | Verify and address Uyên's PR #37 review | A41-task28a-review | `d8a13a6` |
| B55-task18-review | Merge origin/main (PR #33) and add S4 gallery ownership tests | A61-task18-review | `e355b2a`, `50ec91f` |
| B56-g5-clash-check | Implement and harden G5 POST /api/schedule/clash-check (R1) | A62-g5-clash-check | `b08930c`, `c1116e3`, `129a0a9`, merged via `047deb0` |
| B41-task21b | R4 and R8 70% remaining payment and its VNPay return | A42-task21b | `4c64354` (test), `c6402ef`, `8cfeeda`, `4876ea4` |
| B42-task22 | R9 reminders (npm run reminders and GET /api/reminders) | A43-task22 | `99f413c` (test), then `a2c17a2` |
| B43-g8-staff-jobs | Verify and test G8 Staff Jobs | A44-g8-staff-jobs | `9cbd296`, `472a714` |
| B44-g8-pr38-review-fix | Address PR #38 review findings on `diep/g8-staff-jobs` | A45-g8-pr38-review-fix | `19a4d30` |
| B45-task28b-task33-plan | Plan Batch 2 integration and the backend security documentation handoff | A47-task28b-task33-plan | None; planning only |
| B46-task28b-task33-task29 | Execute Batch 2 integration, document security checks and build the production client | A48-task28b, A49-task33-kien, A50-task29, A52-task29-vnpay-sandbox | Local changes on top of `16321ed` at this stage |
| B47-task29-live-vnpay | Finish live payment and production acceptance | A53-task29-live-payments | `82170a1`, `3a87c5a`, `b2d6a57` |
| B48-task28b-task29-task33-review | Align the draft review and tracker with the task requirements | A54-pa4-review-handoff | No new source commit; draft PR #41 and tracker update, citing `82170a1`, `3a87c5a`, `b2d6a57` |
| B49-pr41-review | Address the checkout review and return PR #41 to Uyên | A55-pr41-review | `a1c73c0`, `d59f4e6`, `4168b9e` |
| B50-task25-contract-check | Fresh-seed `docs/api/` contract verification and unmodified runner alignment | A56-task25-contract-check | `57c0522`, `b97b772`, `d3d967f`, merge `18e5748` |
| B51-task31-tdd-audit | Read-only audit of test-first development and test integrity for R1-R9 and S1-S5 | A57-task31-tdd-audit | `625caa3`, `80ce8fa` |
| B52-task33-template | Complete Kiên's backend evidence in Uyên's template | A58-task33-template | `c2cf8fe` |
| B53-task34-ai-log-sync | Audit PA#4 chats and synchronize AI-LOG.md for STT 34 | A59-task34-ai-log-sync | `292c1ff`, `379bf9d` |

### B1 - Read the requirements and prepare the plan

Prompt:

```text
Read the supplied project reference links to understand the project and the
work to do. Read the updated course documents carefully, covering PA3 through
the remaining milestones and the completed PA1 and PA2 work.

Read the team tracking sheet and plan its first three preparation items:
Git identity verification, the team kickoff and repository preparation.
List the parts requiring my cooperation.
```

The requester confirmed which archive had actually been submitted for PA3. The assistant was to compare its Git HEAD with the current checkout before selecting the `pa3` tag target. The existing archive was evidence, not a source from which to invent replacement commits.

### B2 - Execute identity verification and repository preparation

Prompt:

```text
Start carrying out the preparation plan and update AI-LOG.md and brief.md.
Prepare and explain the parts requiring my cooperation. Initially, do not
commit or push. Skip the team kickoff because the leader has not supplied
further instructions.
```

During execution, Kiên subsequently authorized the assistant to manage the preparation commits and push. That approval superseded the initial restriction for this work. The resulting Git operations are recorded as assistant-executed under Kiên's configured identity, not as manually executed student work.

The execution constraints were:

- Preserve the actual submitted PA3 commit before deleting the static prototype.
- Inspect readable history and branches for secrets without publishing credential values or rewriting shared history.
- Make `.gitignore` the first new PA4 commit and prototype removal a separate later commit.
- Remove only the four obsolete root prototype files; preserve the React application, API contracts, mock and original reference screenshots.
- Keep `AI-LOG.md` and `brief.md` local and include their active root copies in the submission ZIP.
- Verify the client still builds and the mock contract and representative browser behavior remain intact.

### B3 - Hand the changes to Diệp for review

Prompt:

```text
Create a PR for Diệp to review the repository preparation and update progress
for Git identity verification and repository preparation in the team sheet.
Keep AI-LOG.md and brief.md local and include them in the submission ZIP.
Write a very detailed PR description.
```

The assistant initially opened a draft and assigned Diệp. The requester clarified that the work should be ready for review. The assistant then converted the PR and sent the formal review request to `bicdiep`, Diệp's GitHub account.

## Result and evidence

### Identity and submitted baseline

At the initial inspection, Kiên's repository-local Git identity was `Trung Kien <kientrungg199@gmail.com>` and matched his earlier commits. The other members' machine settings and required team-chat outputs were not available to this session; no team-wide verification is claimed here.

The archive used during the initial preparation recorded HEAD `ddb8f98ca93904cc73cd6654f887d575dd406474`. The starting checkout was seven commits behind that source. The original objects were recovered and their connectivity checked. The published annotated `pa3` tag points to that original commit. Included tracked archive files matched it after normalizing Windows line endings; packaging exclusions were distinguished from source edits. The archive supplied for the later log import records a subsequent commit; B9 explains the discrepancy and the requester's explicit decision to preserve the existing tag.

### Repository changes

| Commit | Change | Reason |
| --- | --- | --- |
| `7b64c9d370a901776c774788d8391afc17fe66cf` | Add six `.gitignore` rules | Protect local notes, environment variants, `server/.env`, `marking.env` and uploads while keeping `.env.example` trackable |
| `f22e4a5d14d90b1eddf79c11f098cd919b992bd6` | Delete root `index.html`, `booking.html`, `studio.html` and `style.css` | Remove the obsolete PA2 prototype in a separate commit after preserving PA3 |

The active files `client/index.html` and `client/src/styles/style.css` remain. Client imports were checked before deletion. Root assets, screenshots, `mock/`, `tools/` and `docs/pa1/` were retained. The two cleanup commits do not modify `client/`, `mock/`, `docs/api/` or `AGENTS.md`.

The branch `codex/pa4-preparation` is the published branch containing these changes. Relative to `main`, PR #16 also includes existing PA3 commit `ddb8f98`, which updates `FRONTEND.md` and adds historical HTML-validation evidence. Those inherited files are identified separately in the PR; they are not new PA4 implementation or verification results.

### Checks performed

| Check | Observed result |
| --- | --- |
| Historical credential inspection | 151 reachable commits and 428 file versions inspected; no real service credential identified within the stated scan limits |
| Ignore/path checks | Ten assertions passed, including `.env.example` remaining trackable |
| Production build | Passed using installed dependencies; all 17 output files matched the existing production bundle at verification |
| Fresh mock contract check | 117/117 examples and 30/30 endpoints passed; zero FAIL lines |
| Catalog layout | No horizontal overflow at 360, 768 and 1280 pixels; one `h1` |
| Staff access | Sign-in through the UI, direct `/staff/jobs` navigation and refresh passed |
| Catalog data states | Loading, error, in-place Retry and empty states passed across the four mock modes |
| Browser errors and outside requests | Zero page errors and zero outside requests recorded |
| Rendered HTML | The public catalog and staff-jobs pages passed official Nu HTML Checker 26.11.28 with no messages |
| Git publication | Two ordered commits and the `pa3` tag published; remote targets verified; working tree clean |

Checks ran on Windows with Node 24.21.0, installed Vite 6.4.6 and Chrome. They are representative preparation checks, not a new exhaustive audit of G1-G11 (the eleven main-flow steps in the GradStudio brief) or a test of a future Express backend. A later Git checkout converted two bundle files from LF to CRLF; normalized contents remained identical and no application test was weakened.

The credential scan covered readable refs, historical file contents and commit messages. Generic matches were reviewed as demo inputs or validation messages. It was a pattern-based inspection, not proof that every possible secret was absent. The original archive contained an unresolved internal Git checkpoint reference whose unavailable object could not be inspected; the submitted source graph and current repository refs were readable. No real service credential requiring rotation was identified.

Reproducible repository checks:

```powershell
git rev-parse 'pa3^{commit}'
git show --stat 7b64c9d
git show --stat f22e4a5
git diff --exit-code pa3 f22e4a5 -- client mock docs/api AGENTS.md
```

For the contract check, start a fresh mock with `node mock/server.mjs` in one terminal, then run this from the repository root in another:

```powershell
node --dns-result-order=ipv4first tools/contract-check.mjs --base http://localhost:3001
```

### Review and handover

At the initial handoff, PR #16 was open for review with a formal request sent to `bicdiep`. Its description included requirement coverage, the baseline distinction, scan limitations, check results, reproduction commands and a reviewer checklist. B9 records the later requested changes and renewed review request. No review approval or merge is claimed.

The initial sheet update recorded identity verification as in progress and repository preparation as awaiting feedback, with the PR link. Existing task descriptions, deadlines, dropdown rules and the deferred kickoff item were preserved at that handoff. These are historical update results, not a claim about later teammate edits. No sheet update was performed for B9.

At the initial handoff, the cumulative AI log and this request record were kept local for submission. B9 then published the submitted PA3 log with an empty PA4 heading, keeping actual PA4 entries local. The Publication and chronology section records the later authorization to publish those PA4 entries. Earlier submitted log content was not rewritten.

### B4 - Prepare the PA4 server scaffold and failing S2 test

At the time of this request, tracker task 6 denoted Kiên's Node 22 package and configuration scaffold; it is now tracker task 7. S2 is the rubric's check that the server stops with a clear message when `JWT_SECRET` is missing.

Prompt:

```text
Read the project links, the course materials from PA3 through PA6, the earlier
PA1 and PA2 work and the PA4 task sheet. Plan task 6 and identify which steps
need my participation.

Implement task 6 according to that plan. Build the scaffold, verify it on
Node 22 and run the S2 test so it fails for the intended reason. Send me the
diff for my commit before you add the JWT_SECRET guard.
```

The scaffold uses CommonJS, Express 4 and the seven server dependencies in task 6. Application code reads the environment only in `server/src/config/env.js`. `clock.js` reads `APP_NOW` through that module and treats a timestamp without an offset as Vietnam time. The startup-level S2 check can run through the server entry point once that entry point exists.

Checking instructions: run `npm ci --ignore-scripts` from a clean copy of the server manifest and lockfile under Node 22. Run `node --test server/test/s2-env.test.js` from the repository root. The positive control must load configuration with a test secret. The negative case must fail on the scaffold because it still exits successfully without a secret. Commit the test separately before adding the guard, then rerun the same test.

Related AI-log entry: A4. The scaffold and failing test are prepared on `codex/pa4-task-06`, based on `f22e4a5`. Kiên's commits are pending.

### B5 - Verify the red commit and prepare the S2 guard

Prompt:

```text
Commit the scaffold and the failing test for me. Verify both commits, add the
JWT_SECRET guard, rerun the exact same test on Node 22 and send me the guard
diff so I can commit it.
```

Codex made the authorized local commits under Kiên's configured Git identity. Scaffold `0330fb4` contains only the four manifest, lockfile and configuration files. Its direct child, `f9392c7`, adds only `server/test/s2-env.test.js`. A clean copy of the files from that commit reproduced one pass and one failure before the guard was written. The failure was the expected exit code 0 instead of 1 when the secret was absent.

The guard is an unstaged change to `server/src/config/env.js`. The same test file passed both cases on Node 22.23.5 without edits. Kiên retains the guard commit. The server-start test through `npm start` still depends on the later entry point.

Related AI-log entry: A5.

### B6 - Commit the S2 guard and verify task 6

Prompt:

```text
Commit the JWT_SECRET guard. Rerun the S2 test on Node 22 from that commit and
confirm that PA4 task 6 is complete. Keep the commit local.
```

Commit `34d5206` contains only the guard in `server/src/config/env.js`. From a clean export of that commit, the unchanged S2 test passed both cases on Node 22.23.5. The clean export also passed `npm ci --ignore-scripts` and loaded all seven dependencies. Task 6 is complete locally. Related AI-log entry: A6.

### B7 - Publish task 6 for review and update the tracker

Prompt:

```text
Check what has been completed for PA4 task 6. If the implementation is
complete, open a pull request if needed, write a detailed description and
update the team task sheet.
```

The recheck passed on Node 22.23.5. Codex published the task branch at `34d5206` and opened draft PR #17 against `codex/pa4-preparation` because the preparation PR (#16) is still open. The task 6 PR contains three commits and five files. The PA4 tracker marks implementation verified and review pending. Related AI-log entry: A7.

### B8 - Request review for task 6

Prompt:

```text
Mark PR #17 ready for review and request Bích Diệp's review. Leave it unmerged.
```

GitHub confirms that PR #17 is open, ready and unmerged, with a pending request for `bicdiep`. The PR description and task 6 tracker reflect the current review state. Related AI-log entry: A8.

### B9 - Address the repository-preparation review

Date: 2026-12-09 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt:

```text
Check whether Diệp has reviewed PR #16 for PA4 tracker item 3, repository
preparation. Address her feedback, verify the corrections and submit them
for review again. Publish the complete AI-use log from the submitted PA3
archive, preserving the earlier entries. Keep the existing pa3 tag unchanged
and append only an empty PA4 heading to the repository log; actual PA4
execution content must remain local for the submission. Do not update the
tracking sheet for this correction.
```

Execution decisions: Kiên approved the concrete plan before any changes. Diệp's review requested removing the ignore rules for `AI-LOG.md`, `brief.md` and `SELF_ASSESSMENT_REPORT.md` and adding the submitted log baseline in a separate commit. The old PA3 self-assessment report was explicitly excluded. A new repository brief remains a later team deliverable. Codex made and pushed the two approved correction commits without a merge, rebase or force push.

Provenance: the currently supplied PA3 archive records HEAD `1b1edcf9f700fb01fd0a0d80654209b9302c5714`, whose direct parent is the accepted tag target `ddb8f98`. Its extracted log matches the ZIP entry exactly. Kiên explicitly chose to import that complete log while leaving `pa3` unchanged. No application source from the later archive commit was imported. The submitted log contains 240,873 bytes; appending only the empty heading produces 240,883 bytes. The historical prefix is byte-identical in the committed Git blob.

Checks and outcomes: `9a9051e` changes only `.gitignore`; its child `f7e31aa` adds only `AI-LOG.md`. Thirteen ignore assertions passed, keeping all three evidence names and environment examples trackable while protecting local notes, real environment files, uploads and dependencies. The added log had no matches in the checked credential patterns. The original eight PA4 log entries and eight brief sections were preserved in the active local pair; both documents contain only PA4 milestone content. The current backend checkout remained at `34d5206`, and `pa3` still resolves to `ddb8f98`. Refreshed `main` was already an ancestor, so no rebase was needed. These documentation-only changes did not require rerunning the earlier application tests.

Review handoff: PR #16 now has a detailed updated description and a [response to Diệp's feedback](https://github.com/tkien-ngdinh/DUKStudio/pull/16#issuecomment-7539208471). GitHub confirms head `f7e31aa`, 20 changed files across five commits relative to `main`, ready-for-review state and a new review request for `bicdiep`. The previous changes-requested decision remains pending another review. No approval or merge is claimed. Related AI-log entry: A9.

### B10 - Update the PA4 backend assistant rules

Date: 2026-12-09 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt:

```text
Read task 6 in the current PA4 tracking sheet and update AGENTS.md according
to its requirements and the supplied explanation of commit conventions and
their relationship to the rubric. Present the specific additions for my
approval before implementation.

Implement the approved plan. I authorize you to commit each added line
separately as required, but do not push.
```

Scope and approval: the current task 6 is the backend rules-file update, owned by Kiên. The scaffold previously called task 6 is now task 7. Kiên approved removing obsolete frontend-only rules and adding the server stack, configuration boundaries, ownership, Git workflow, backend prohibitions and completion checks. His explicit authorization permits Codex to make local commits for this work; it does not authorize a push, merge or automatic commits for unrelated work. The general rule still requires the contributor to commit unless the requester grants a specific exception.

Required additions: Node 22, CommonJS, Express 4, PostgreSQL 17 through DATABASE_URL, and the approved express, pg, jsonwebtoken, bcryptjs, zod, multer and nodemailer libraries. Only server/src/config/env.js reads process.env; missing or blank JWT_SECRET stops configuration loading without a fallback. The application clock reads APP_NOW. The never list covers committed secrets, unrestricted CORS, SQL assembled from request strings, weakened or skipped tests, contract or seed changes made solely to pass checks, installation-script packages, gateways outside the sandbox, unauthorized agent commits and schema changes outside server/db/schema.sql. Existing dependency-approval, English-language and original-reference protections remain.

Workflow requirements: record file ownership, actual contributor identity, kien/..., diep/... and uyen/... branch conventions, the Kiên -> Diệp -> Uyên -> Kiên review cycle and descriptive test(...), feat(...), docs(api): and log: messages. Commit necessary contract changes before implementation. For each rule, write and demonstrate a failing test, commit it, then implement and rerun the unchanged test. Checkpoint before new implementation requests, inspect test diffs and keep resources or rules independently reviewable. Preserve the distinction between required submission evidence and private working notes.

Execution: Codex created the local branch kien/pa4-agents-rules from f7e31aa, without changing the existing backend checkout. The deletion-only cleanup is 5a361119db776fddc5a2ed47933d42cd831b83bb. Each of the 48 added lines was then written, checked and committed before the next line was introduced; the final commit is 084292faf8641e25e5b1cd7eed7c30560eafc048. This is an incremental history, not a completed rewrite split into replacement commits afterward. All commits were made by Codex under Kiên's verified configured identity with his authorization.

Checks and outcomes: the audit inspected all 49 commit patches, exact parent order and author/committer fields. The cleanup adds zero lines; every subsequent commit adds exactly one physical nonblank line. Only AGENTS.md changes relative to the branch base. Seventeen requirement groups passed coverage inspection, the obsolete frontend-only material is absent and the final full git diff --check passes. Existing branches, tags, remote-tracking refs, published historical log and the backend checkout remain unchanged. The local rules branch has no upstream. Application tests were not rerun because this work changes only documentation; the new installation, test, seed, real-server contract and BACKEND.md commands are future acceptance requirements, not claimed results of this task.

State at the end of B10: all 49 commits remained local. No push, PR creation, merge or sheet edit was performed. The active PA4 evidence pair remains local for the submission ZIP. Related AI-log entry: A10.

### B11 - Recheck and publish the backend rules for review

Date: 2026-12-09 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt:

```text
Recheck PA4 task 6, the AGENTS.md backend rules update. If it is satisfactory,
push the branch and create a pull request ready for Diệp to review, with a
very detailed description. Update progress in the team tracking sheet.
```

Authorization and scope: this request superseded the previous no-push instruction for the verified rules branch. It authorized publication and the review handoff, not a merge. The local PA4 evidence remains outside the published branch. The current sheet still identifies task 6 as AGENTS.md and task 7 as the server scaffold; only task 6's progress cells were changed.

Recheck: all 49 existing commits passed the documentation/history audit again: one deletion-only cleanup and 48 commits adding exactly one physical nonblank line each, correct parent order and configured contributor identity, and AGENTS.md as the only changed file. Seventeen coverage groups and the full whitespace check passed. The file needed no correction, and no new source commit was created. The previous ten log entries and prompt sections remained intact. No application test was rerun for this documentation-only review.

Publication: pushed kien/pa4-agents-rules at 084292faf8641e25e5b1cd7eed7c30560eafc048 and opened [PR #18](https://github.com/tkien-ngdinh/DUKStudio/pull/18), ready for review with a formal request to bicdiep, Diệp's GitHub account. The base is codex/pa4-preparation because PR #16 remains open; this keeps the review to one file and 49 task-specific commits. The description covers each requirement, configuration boundaries, test-first workflow, the explicit agent-commit authorization, per-line history, verification limits, evidence-publication policy, reproduction commands and a reviewer checklist. The individual commits are retained for inspection.

Remote verification: GitHub returned the expected head, base, open/non-draft state, requested reviewer, 49 commits and AGENTS.md-only file list. The saved detailed description matches the published text, and the remote file matches the verified document with SHA-256 858348b6544db5b7f20ab48ae3547a1a393cd6251a8d5b7107be58d660194681. The branch tracks the published head. The existing backend checkout, historical root log, pa3 tag and unrelated branch targets remain unchanged.

Progress update: changed only E8, F8 and H8 in the PA4 tracking tab, Trang tính2. E8 uses the existing dropdown value Đang feedback, meaning implementation is verified and independent review is pending. F8 retains the AGENTS.md output and adds a clickable PR #18 link. H8 preserves the original guidance and appends the checked result, branch dependency and pending review. Readback confirmed the three values, neighboring cells, formatting and validation; the native sheet showed readable wrapping and the link at 100% zoom. Existing ownership, deadline, rubric columns and task 7 were preserved.

State at the end of B11: PR #18 was published and awaiting Diệp's review. No approval or merge is claimed. The active PA4 evidence pair remains local and must be included when preparing the submission ZIP. Related AI-log entry: A11.

### B12 - Address Uyên's review and publish the PA4 evidence

Date: 2026-12-09 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt:

```text
Check whether Uyên has reviewed PR #18. If she has left feedback, address it,
verify the corrections and reply on the pull request.
```

Authorization change: Uyên's requested root evidence conflicted with the earlier explicit local-only instruction. The assistant asked about that specific conflict while continuing the independent review work. Kiên then authorized publishing the actual PA4 brief and log. That approval superseded the old local-only policy. The existing English prompts, substantive execution requirements, model fields and actual evidence were retained; private paths, unrelated conversation and invented provenance were excluded.

Review findings: Uyên, GitHub account nguyenthanhhauyen, requested changes on 9 December. She accepted the original 49-commit sequence, the backend never list, stack and workflow. The blocking issue was the rule that kept actual PA4 evidence local. She also requested a retarget to main after PR #16's merge and suggested six conventions: integer VND, one error handler, explicit HS256 JWT verification, upload magic-byte validation, rule-prefixed tests without skipped/exclusive/todo cases, and the start/seed/reminder command list.

Implementation: changed the evidence rules to require root AI-LOG.md and brief.md, separate same-day log-entry commits and preservation of submitted history without backdating. Added all six suggested conventions. Each rules-file correction was checked and committed with exactly one added physical line; the three policy replacements and later strict test wording also remove one old line each. The ten rules commits are 3d97147, 8578289, 73fc763, 7b71512, 2e18cd4, e315ccd, 0cbd78a, 4dd2007, aebb770 and a36bf6b.

Evidence publication: commit 38a59e2 publishes the eleven existing PA4 entries and this PA4 brief at the repository root. The submitted PA2/PA3 log bytes are preserved exactly; only the PA4 section is edited. The earlier eleven prompt blocks remain unchanged. The publication note identifies the real work dates and the first Git publication date; it does not claim that today's import supplies missing same-day commits for earlier work. This review correction is recorded separately on 9 December. Root and local PA4 working copies are synchronized.

Verification and handoff: checked exact commit paths and one-line additions, contributor identity, document structure, explicit unknown-model fields, English prompts, task-code explanations and absence of personal paths. Confirmed that all 240,873 submitted historical log bytes are unchanged and that only AGENTS.md, AI-LOG.md and brief.md differ from main. Full whitespace checks and a merge-tree dry run against main passed; application files and tests are unchanged. PR #16 was merged at 12dc8e8, so PR #18 was retargeted to main without rebasing or rewriting the original commits. GitHub reported it mergeable without conflicts.

A [detailed response to Uyên](https://github.com/tkien-ngdinh/DUKStudio/pull/18#issuecomment-7552462442) identifies the corrections, explicit agent attribution, publication-history limitation and checks. A formal re-review request was sent to nguyenthanhhauyen. Approval and merge remain pending. No sheet update or new application test result is claimed for this documentation-only correction. Related AI-log entry: A12.

### B13-task8 - Implement and verify the task 8 PostgreSQL seed

Date: 2026-12-09 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt (English translation):

~~~text
Implement task 8 now. Write the schema, pool and seed, then run the seed twice to verify it. Tell me if PostgreSQL requires manual configuration.
~~~

Scope: PA4 tracker task 8. Use the database and demo data required by the tracker. Verify the reset on a disposable PostgreSQL 17 database. Related log entry: A13-task8.

### B14 - Review Diệp's PA4 API contract and verify the fixes

Date: 2026-12-09 to 2026-12-11 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Read the project context links and course materials in docs/. Use the completed PA1 and PA2 work and the PA3 frontend and mock as background, and check the requirements from PA3 through the remaining milestones.

Find Diệp's latest pull request, identify the corresponding PA4 tasks from the team tracker, and review the changes in detail against the contract and rubric. Post a detailed review on her pull request when finished. When Diệp updates the PR, review her actual revisions against the earlier findings and report what is resolved, what still blocks approval, and whether the contract is ready for integration.
~~~

Scope: PR #19 covers Task 11 and the API-contract portion of Task 4. Check the active endpoints, signed payment results, isolation from fresh seed state, proposal decisions, protected preview delivery and the behavior of the course checker. Use the exact reviewed commit for each follow-up and verify each posted comment. Fresh-seed execution against the implemented PA4 routes belongs to Task 25. [PA4 tracker](https://docs.google.com/spreadsheets/d/1notoPKMu2usG3SHEpCWJMWzQ__B2jPI5qgPeySQx54k/edit#gid=685535778&range=B6:I13) · [PR #19](https://github.com/tkien-ngdinh/DUKStudio/pull/19)

Related AI-log entry: A14.

Commit evidence: The successive reviewed heads were `3b33300`, `e25c9d6`, `4accac5`, `d8c2ace` and `1f1a744`. These are PR revisions prepared by Diệp. The review itself created GitHub comments.

### B13-task5 - Task 5: prepare the VNPay sandbox, local mail catcher and marking.env

Date: 2026-12-09 (ICT). Tool: Claude Code. Model: Claude Sonnet 5.5 (claude-sonnet-5-5). Requester: Nguyễn Thanh Hạ Uyên, 24120243. Tracker item: 5 (VNPay sandbox, Mailpit, marking.env, brief.md); in the original PA4 plan this is T3.

Prompt:

```text
You are building the Express back end for GradStudio (PA#4). Read AGENTS.md,
docs/api/ and the PA#4 rules before doing anything.

Constraints (binding):
- Implement the contract in docs/api/ exactly. Rules R1-R9 and the five
  security flaws S1-S5 are requirements, not suggestions.
- Order of work for every rule: write the tests first, run them, confirm they
  fail for the right reason (not a syntax error, not a 404 for a missing
  endpoint), stop so I can commit. Only then write the code.
- Every R/S test must pair the failing check with a successful request so it
  cannot pass because of a 404.
- Never edit server/test, docs/api or the seed to make a test pass. If you are
  blocked, stop and say so.
- Stack: Node 22, Express 4, PostgreSQL 17 (pg, parameterised $1,$2 queries
  only, no string concatenation), jsonwebtoken (HS256 only, jwt.verify with
  algorithms), bcryptjs, zod, multer, nodemailer, node:test.
- No package that needs an install script (npm ci --ignore-scripts must work).
- No bare cors(), no secrets in code, one module reads process.env, one error
  handler, money as integer dong.
- Do not run git commit. Keep each change small enough for me to read the diff.

Definition of done: npm ci --ignore-scripts, npm test (green, offline),
npm run seed twice gives identical state, and the checks listed in BACKEND.md.
```

Provenance and scope: this prompt text was drafted during the session and supplied by the requester as the standing instruction for agent work in task 5. Its final line, which asked the assistant to replace the whole PA3 brief, was not carried out because brief.md already held the tracked PA4 record written by the file owner. Instead, this section was appended and no earlier section was changed.

Work performed (part A of task 5, mostly manual):

- Mail catcher: the requester has no Docker. Mailpit was chosen as a plain Windows binary instead; the Scoop route failed because Scoop was not installed. The expected local setup is SMTP on 127.0.0.1 port 1025 and the web inbox on localhost port 8025, with empty SMTP user and password.
- VNPay sandbox: the requester started the sandbox merchant registration. The first attempt was rejected as "email or website already registered", which pointed at the placeholder website address or an email used earlier. The registration result, TmnCode, HashSecret and test-card details are not recorded here and are not claimed as done.
- marking.env: created outside the repository with every variable name from the PA4 plan, the sandbox URL, the return URL (http://localhost:4173/thanh-toan/ket-qua), APP_NOW=2026-10-23T14:00 and a freshly generated random JWT secret. The VNPay TmnCode and HashSecret and the database password are placeholders that the requester must fill in locally. The file is not tracked, and git status showed no new path.

Open items: server/.env.example is not on main yet (it is on Kiên's unmerged branch kien/pa4-task-09-10, tracker item 10), so the variable names in marking.env must be compared with it once it is merged. The VNPay credentials, the test-card notes for BACKEND.md and a working Mailpit run are still pending. No credential was committed, pasted into the conversation or written to this brief.

Related AI-log entry: `A13-task5`.

### B15 - Build the Express foundation for Tasks 9 and 10

Date: 2026-12-10 (Asia/Saigon).

Tool: Codex. Model: GPT-6.2 Sol.

Prompt:

~~~text
Implement the parts of tasks 9 and 10 that can start now: the Express scaffold, error handler, validation, .env.example, and npm test. Verify that work. Leave auth and the dependent helpers until PRs #19 and #21 are integrated.
~~~

Related AI-log entry: A15.

Commit evidence: The foundation changes were uncommitted on kien/pa4-task-09-10 at that stage.

### B16-PR21 - Verify Uyên's task 8 review and fix confirmed issues

Date: 2026-12-10 (ICT). Tool: Codex. Model: GPT-6.2 Sol.

Prompt (English translation):

~~~text
Uyên reviewed PR #21. Verify the review and fix the points that make sense.
~~~

Scope: Verify the findings at the reviewed head and implement the database changes supported by the written PA4 contracts. Keep the pending team decisions separate. Related log entry: A16-PR21.

### B17-PR19 - Address the remaining API contract review findings

Date and time (ICT): 2026-12-11; exact start time not recorded in the available session metadata.
Requester: Dương Thị Bích Diệp (24120247).
Tool: Copilot SDK in VS Code
Model: Standard

Prompt:

```text
Fix the three remaining review findings in the API contracts according to the
proposed direction, without diverging from the PA4 rubric or AGENTS.md. Ask me
if any clarification is needed.
```

Review source and findings: Kiên's three P1 findings were posted on PR #19 against commit `4accac5`: stale PA#3 fixture assumptions, an accept/decline sequence that reused an already-decided proposal, and incomplete Q2 recovery behavior across `PATCH /api/bookings/:id` and `POST /api/payments/vnpay/return`.

Clarifications and decisions: The requester confirmed the post-recovery replay policy (`already_applied: true`, resolved payment and current booking state) and that the ownership example should use customer2 against Linh's real `GS-1024` booking. No other clarification was required.

Scope and changes: Updated `docs/api/03-chat.md`, `04-schedule.md`, `05-bookings.md`, `06-payments.md`, `07-reminders.md`, `08-jobs.md`, `09-gallery.md` and `docs/api/README.md`. Added fresh-seed setup/reads, retained runnable refusal examples when signed gateway state is unavailable, and labeled dependent successes as walkthroughs. Made chat proposal IDs distinct and separated the decline flow. Reconciled Q2 in booking, payment and master contracts: a failed recovery leaves the original booking and `paid_unapplied` payment unchanged; a successful recovery reserves the new slot, applies the existing payment, creates jobs and a reminder once, and sends the agreed chat notification; a replay returns the resolved outcome. Kept the upload walkthrough at exactly 5 MiB with a server-generated UUID filename example. No backend code, schema, seed, tests or dependencies were changed.

Rejected and preserved: Did not alter the PA#4 rubric or seed to satisfy examples, make an unsigned gateway success executable, or begin backend implementation. Preserved pre-existing staged changes outside `docs/api/`. No commit or push was made.

Checks and outcomes: `git diff --check` and `git diff --cached --check` passed. A static scan found 120 runnable request/response pairs with no pairing errors and coverage for all 31 master-table endpoints. The contract checker's loose-JSON parser accepted all 120 response bodies. `node --check tools/contract-check.mjs` and `node tools/contract-check.mjs --help` passed. An initial ad hoc scan had an over-escaped Markdown-fence regex and returned zero examples; after correcting the scan, the results above were obtained.

Not run / pending: The live Express contract checker was not run because the current server package has no API start script or route implementation. Independent review, backend execution and PR update remain pending; no approval or merge is claimed.

Git evidence: The base commit before this request was `4accac5`. The API contract changes were committed by the requester in `d8c2ace` on 2026-12-11; the related B17/A17 evidence entries remain uncommitted. Related AI-log entry: A17-PR19. Check staged and unstaged diffs separately before committing evidence so entries are not accidentally mixed.

### B18-PR19 - Resolve the follow-up checker findings

Date and time (ICT): 2026-12-11; request received at 19:43, exact edit start time not recorded.
Requester: Dương Thị Bích Diệp (24120247).
Tool: Copilot SDK in VS Code
Model: Standard

Prompt:

```text
Review Kiên's two follow-up checker findings against the PA#4 rubric and
AGENTS.md. If they are valid, make the narrowly scoped fixes without changing
the API semantics or the PA#4 seed.
```

Review source and findings: Kiên's follow-up review of commit `d8c2ace` on PR #19 reported that `{{token:customer2}}` was absent from the checker-readable demo-account tables and that the `prop-06` setup response omitted the standard `message` field.

Rubric and ownership decisions: Read the PA#4 Express backend rubric. Its demo-account list and S4 explicitly require `customer2` for ownership checks. The requester confirmed Kiên's approval to add the PA#4 account to `FRONTEND.md` while keeping the five PA#3 rows intact. The new row is labeled PA#4 backend-only and the related summary text distinguishes it from the PA#3 mock accounts.

Scope and changes: Added the seeded `customer2` credentials to the checker-readable table in `FRONTEND.md`, without changing the existing PA#3 account rows. Updated the `prop-06` setup response in `docs/api/03-chat.md` to include the standard `message` object and added a dated entry to that file's `## Changes` section. No API behavior, contract semantics, seed data, server code, tests or dependencies were changed.

Preserved: Existing PA#3/PA#4 history and all other files, including the pre-existing edits in `AI-LOG.md` and `brief.md`.

Checks and outcomes: The whitespace check for `FRONTEND.md` and `docs/api/03-chat.md` passed. A Node.js check using the contract checker's Demo accounts table parser resolved `customer2` to the seeded email and password and confirmed its PA#4-only label. Another check parsed the `prop-06` response and recursively compared its JSON shape with the standard `propose-time` success; the shapes matched and `prop-06` remained pending. Initial ad hoc assertions failed due to Unicode handling and a heading matcher that did not account for punctuation; the corrected checks passed. A broader whitespace check reported existing trailing spaces in prior `AI-LOG.md` and `brief.md` lines; those lines were not changed as part of this fix.

Review outcome: Kiên reviewed `1f1a744` and confirmed both findings are resolved. The checker resolved all account references, parsed 120 request/response pairs and covered 31/31 endpoints. No documentation blockers remain.

Not run / pending: Fresh-seed execution against the PA#4 Express API, including the VNPay walkthrough, remains pending.

Git evidence: The demo-account change is in `5455ee8`; the `prop-06` response correction is in `1f1a744`. The reviewed HEAD is `1f1a744`. Related AI-log entry: A18-PR19.

### B19 - Independently review the VNPay payment lifecycle revisions

Date: 2026-12-12 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Continue the review of Diệp's payment-contract updates on PR #19. Check the proposed checkout expiry, retries, booking and Admin reconciliation fields, and the use of a signed VNPay payment timestamp. Re-review the follow-up changes against the findings. Confirm whether the blocker on which transaction counts is resolved, and whether the reviewed head can merge into main.
~~~

Checking instructions: Compare the revised contract with the VNPay specification and the class-wide payment clarification as documented in the PR. Trace competing captures with different transaction references, both callback orders for deposit and remaining payment, unresolved gateway outcomes and the boundary between the checkout clock and the scheduling story clock. Keep the readiness decision pinned to the reviewed head. The direct product-owner source check is recorded in B21.

Related AI-log entry: A19.

Commit evidence: Reviewed `cd66bf2`, `649d6ca` and `29e7605`. Diệp authored the contract changes. The review produced GitHub comments and a merge-readiness check.

### B20 - Merge the reviewed API contract and close Task 11

Date: 2026-12-12 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Merge Diệp's reviewed PR #19 into main. After the merge is confirmed, mark Task 11 complete on the PA4 tracker.
~~~

Execution decision: The requester authorized this merge and the Task 11 tracker edit. Verify the head is `29e7605`, keep the PR's commit history, and update the Task 11 status cell after verifying the merge. Read the tracker back and verify that the selected dropdown value is `Hoàn thành` (Complete). [Task 11 status cell](https://docs.google.com/spreadsheets/d/1notoPKMu2usG3SHEpCWJMWzQ__B2jPI5qgPeySQx54k/edit#gid=685535778&range=E13)

Related AI-log entry: A20.

Commit evidence: GitHub recorded the merge into `main` as `cb40bb113b93f9c33a054d45de82e3c0d0682b44`.

### B21 - Check the team defaults and product-owner confirmation for Task 4

Date: 2026-12-12 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Check whether Diệp's Task 4 is complete. Verify the team decisions in BACKEND.md section 9 and verify the product-owner decision and its confirmation. Update the tracker only if the required work is complete.
~~~

Checking instructions: Read `BACKEND.md` on `main` if present, compare the merged API defaults and class-wide clarification with the original product-owner reply, and confirm what Diệp recorded in PR #19. Use the existing Task 4 tracker row to determine whether the status can change. [Task 4 status cell](https://docs.google.com/spreadsheets/d/1notoPKMu2usG3SHEpCWJMWzQ__B2jPI5qgPeySQx54k/edit#gid=685535778&range=E6)

Related AI-log entry: A21.

Commit evidence: PR #19 contains the API contract changes in merge commit `cb40bb1`. This check produced an evidence-based status report.

### B22 - Complete the Express, test harness and JWT work for Tasks 9, 10 and 12

Date: 2026-12-12 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Complete PA4 Task 9 (Express and authentication), Task 10 (server setup and test helpers), and Task 12 (test-first JWT behavior) together on the existing task branch. Preserve the earlier AI log and brief changes committed on that branch, and record this work in both files. Make focused local commits as the work progresses. Verify the failing JWT tests and commit them before implementing the behavior. Rerun the same tests unchanged. Follow the agreed plan thoroughly and stop for any step that requires me to act.
~~~

Execution requirements: Checkpoint the existing scaffold and integrate the reviewed PostgreSQL seed and PA4 API contract. Keep the Express app separate from the listener, preserve relative `/api` requests, use one error shape, and validate request data. Provide loopback HTTP and database helpers. Issue eight-hour HS256 tokens from the environment secret and derive authorization from verified claims. Preserve the committed tests, contract and seed during implementation.

Checking instructions: Use Node 22 and a disposable PostgreSQL 17 database. Verify `npm ci --ignore-scripts`, offline `npm test`, two seed runs, `npm start`, strict `01-auth.md` examples and the existing client session flow. For local test reproduction, set `DATABASE_URL` to a disposable database and set `JWT_SECRET` before running `npm test` from `server/`. The helper applies the canonical reset. The grader-style `server/.env` file and explicitly exported variables both work.

Handoff: Protect teammate routes with `requireAuth` followed by `requireRole('admin')` or the roles listed in the contract. Read the authenticated identity and role from `req.auth.userId` and `req.auth.role`. Ownership checks still belong in the individual resources. The existing browser stores its signed session in `localStorage` to survive reload and clears it on sign-out or an authentication `401`. Diệp's independent review and the task branch's integration are pending. See A22 for the observed results and remaining milestone checks.

### B14-task5 - Record the verified results of task 5

Date: 2026-12-13 (ICT). Tool: Claude Code. Model: Claude Sonnet 5.5 (claude-sonnet-5-5). Requester: Nguyễn Thanh Hạ Uyên, 24120243. Tracker item: 5; follows B13-task5.

Prompt:

```text
Record the verified results of tracker item 5 (VNPay sandbox, local mail
catcher, marking.env). State only what was checked, keep every credential,
email address and personal path out of the text, and do not mark the item
complete beyond what the checks show. Append new sections only; do not edit
earlier entries. Do not commit.
```

Results:

- Mail catcher: Mailpit runs locally. A check from the repository machine returned HTTP 200 from the web inbox on 127.0.0.1 port 8025 and found the SMTP port 1025 open, matching SMTP_HOST=127.0.0.1 and SMTP_PORT=1025 in server/.env.example.
- marking.env: the file stays outside the repository and untracked. Every variable name equals the one in server/.env.example on main (compared key by key: none missing, none extra). No placeholder value remains; only key names were read during the check, never values.
- VNPay sandbox: the requester reports that a test transaction with the sandbox NCB test card completed in the browser. This was done on the requester's own machine and was not independently observed by the assistant. The TmnCode, HashSecret, card details and transaction identifiers are deliberately not recorded here.

Still open: the test-card notes and the sandbox host must be copied into the Payments section of BACKEND.md, which is tracker item 27 and does not exist on main yet. The VNPay signature check against real parameters belongs to the later payment tasks (items 19 and 21). No application test was run for this step.

Related AI-log entry: `A14-task5`.

### B15-task19 - Task 19: VNPay and mail services, test first

Date: 2026-12-13 (ICT). Tool: Claude Code. Model: Claude Sonnet 5.5 (claude-sonnet-5-5). Requester: Nguyễn Thanh Hạ Uyên, 24120243. Tracker item: 19 (services/vnpay.js, services/mail.js, scripts/reminders.js skeleton; routes are not mounted until Gate G2).

Prompt 1 (tests only):

```text
Read AGENTS.md, docs/api/06-payments.md (especially section 4 and the
payment clock rules), docs/api/07-reminders.md, server/src/config/env.js,
server/db/schema.sql (payments, reminders) and server/test/helpers.
Do not edit docs/api, server/db, seed, or any existing test. Do not add
packages. Do not run git commit.

Task 19, step 1 - TESTS ONLY. Write server/test/vnpay.test.js and
server/test/mail.test.js. Do not create server/src/services/* yet.

vnpay.test.js (names start with R8):
- "R8 buildPaymentUrl signs sorted params with HMAC-SHA512"
- "R8 buildPaymentUrl sends amount x 100 as an integer string"
- "R8 buildPaymentUrl uses a unique txn_ref per call"
- "R8 buildPaymentUrl takes create and expire dates from the injected
  payment clock in UTC+07:00, not APP_NOW"
- "R8 verifyReturn accepts a correctly signed return" (success pair)
- "R8 verifyReturn rejects a tampered vnp_Amount"
- "R8 verifyReturn rejects a missing vnp_SecureHash"
- "R8 verifyReturn rejects a wrong-length hash without throwing"
- "R8 verifyReturn does not treat vnp_ResponseCode=00 as success when the
  signature is invalid"
- "R8 verifyReturn ignores vnp_SecureHash and vnp_SecureHashType when signing"

mail.test.js (names start with R9): sendMail uses the SMTP settings passed
in, uses an injected transport, and the message contains booking code,
time and place.

Rules: services must accept config and clock as parameters (no direct
process.env read). Each failing case needs a paired success case. No
.skip/.only/todo. Then run only these test files and show that they fail
because the service module/function is missing or returns the wrong value,
not because of syntax errors. Stop after that.
```

Prompt 2 (code, after the tests were committed):

```text
Task 19, step 2. The tests in server/test/vnpay.test.js and mail.test.js are
committed. Do NOT modify them. Implement server/src/services/vnpay.js and
mail.js and a skeleton server/scripts/reminders.js (parse args, no sending
logic yet, exit 0). Use only built-in crypto and the approved nodemailer.
Use crypto.timingSafeEqual after a length check. No process.env outside
config/env.js, no hardcoded secrets or sandbox hosts (the base URL is a
parameter). Do not mount any route. Run the same tests unchanged and report
the output. If a test seems wrong, stop and report it instead of editing.
Do not run git commit.
```

Execution requirements: Work on branch uyen/task-19-vnpay-mail. Write the tests first, show that they fail for the right reason, and stop so the requester can commit. Only then write the code and rerun the same tests unchanged. The services take configuration and the clock as parameters, so server/src/config/env.js is not changed.

Checking instructions: Run `npm ci --ignore-scripts` in server/ on Node 22, then the two test files with `node --test`. Run `git diff -- server/test` after the code step and confirm it is empty. Search the new files for `process.env`, and the tests for `.skip`, `.only` and `todo`.

Results: The test step ended red with "Cannot find module" for both services and no syntax error. The requester committed the tests as `0bf692b` (R8) and `19204ea` (R9), and later committed the code as `eeb2613` (R8) and `1fe2647` (R9). The code step made all 13 tests pass with the tests unchanged. The signature check covers only the HMAC; the amount, `txn_ref` and response-code checks belong to the payment route in task 21.

Handoff: Both services are pure functions of their parameters, so the route must pass the VNPay settings, the payment clock and the SMTP settings. The default payment window is 15 minutes when `expiresInMinutes` is omitted; the route must pass the configured gateway deadline so `expiresAt` matches the contract. `npm run reminders` is not wired in package.json and stays pending. See A15-task19 for the observed results.

### B23-task16-tests - Write Task 16 chat and conversation tests first (TDD)

Date: 2026-12-13 14:09 (ICT, Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity IDE.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read AGENTS.md, docs/api/README.md, docs/api/03-chat.md, server/db/schema.sql, server/scripts/seed.js, server/src/app.js, server/src/middleware/auth.js, server/src/middleware/error.js, server/src/middleware/validate.js, and server/test/helpers/index.js before doing anything.

Task: Phase 1 (Tests First — TDD) for Task 16 (`server/routes/conversations.js` and `server/test/chat.test.js`).

Setup step:
- First, fetch `origin` and create a new branch `diep/task16-chat` from `origin/main` (`git fetch origin; git checkout -b diep/task16-chat origin/main` in `DUKStudio/`). Verify `git status` is clean before creating the test file.

Constraints (binding):
- Follow AGENTS.md strictly: respond in English; use English only in code, comments, and test descriptions (keep exact Vietnamese contract/DB literals unchanged).
- Order of work (TDD): ONLY write `server/test/chat.test.js` in this step. Do NOT create `server/src/routes/conversations.js` or edit `server/src/app.js` yet.
- Run `npm test` and confirm the new chat tests fail for the right reason (e.g. 404 Route not found on unmounted `/api/conversations` endpoints — NOT a syntax error).
- Pair every failing/unauthorized/conflict check with a successful request so no test passes trivially.
- Never use `.skip`, `.only`, or `todo`. Never use `Date.now()`.
- Never edit `docs/api/`, `server/db/schema.sql`, `server/scripts/seed.js`, `server/package.json`, or existing test files.
- Do NOT run `git commit`; keep the diff small and inspectable for me to review and commit.
~~~

Execution requirements: I instructed the assistant to create branch `diep/task16-chat` from `origin/main`, write `server/test/chat.test.js` covering all 6 endpoints in `docs/api/03-chat.md` using `node:test`, `node:assert/strict`, and `{ resetDb, startApp }` with `beforeEach(() => resetDb())`, and verify the expected `404` failures before any implementation.

Related AI-log entry: `A23-task16-tests`.

Commit evidence: `4de9f65` (`test(chat): add conversation and chat contract tests`), committed by me after reviewing the diff.

### B24-task16-impl - Implement Task 16 chat and conversation routes

Date: 2026-12-13 14:16 (ICT, Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity IDE.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read AGENTS.md, docs/api/README.md, docs/api/03-chat.md, server/db/schema.sql, server/src/app.js, server/src/config/clock.js, server/src/db/pool.js, server/src/middleware/auth.js, server/src/middleware/error.js, server/src/middleware/validate.js, and server/test/chat.test.js before doing anything.

Task: Phase 2 — Implement Task 16 in `server/src/routes/conversations.js` and mount it in `server/src/app.js` to satisfy `server/test/chat.test.js` and `docs/api/03-chat.md`.

Constraints (binding):
- Follow AGENTS.md strictly: respond in English; use English only in code and comments (keep exact Vietnamese contract/DB literals unchanged).
- Never edit `server/test/`, `docs/api/`, `server/db/schema.sql`, `server/scripts/seed.js`, or `server/package.json` merely to make a test pass.
- Stack: Node 22, Express 4, PostgreSQL 17 (`pg` via `pool.js`, parameterized `$1, $2` queries only; NO SQL string concatenation/interpolation; allowlist `status` filter values).
- Use `requireAuth`, `requireRole(...)`, `validate(...)` (`zod`), `ApiError`, and `clock.now()`; NEVER use `Date.now()`.
- No new packages or install scripts (`npm ci --ignore-scripts` must work).
- Do NOT run `git commit`; keep the diff small and inspectable for me to review.
~~~

Execution requirements: I instructed the assistant to implement `createConversationsRouter()` in `server/src/routes/conversations.js`, mount it under `/api/conversations` in `server/src/app.js`, enforce ownership and atomic transactions on `propose-time` and `respond-proposal`, and verify `npm ci --ignore-scripts`, `npm test`, two `npm run seed` runs, and `contract-check.mjs --only 03-chat.md`.

Related AI-log entry: `A24-task16-impl`.

Commit evidence: `e96e2dd` (`feat(chat): implement conversation and chat routes`), committed by me after reviewing the diff.

### B27-task14-r1-tests - Write R1 clash check tests first (Phase 1)

Date: 2026-12-13 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read AGENTS.md, docs/api/README.md, docs/api/04-schedule.md, server/db/schema.sql, server/scripts/seed.js, server/src/config/clock.js, server/src/config/env.js, and server/src/db/pool.js before doing anything.

Task: Phase 1 (Tests First — TDD) for R1 clash check (`server/src/services/clash.js` and `server/test/r1-clash.test.js`).

Constraints (binding):
- Follow AGENTS.md strictly: respond in English; use English only in code, comments, and test descriptions (keep exact Vietnamese contract/DB literals such as 'Đã đặt lịch', 'Chờ cọc 30%', 'Phòng B', 'Mai', 'Tuấn' unchanged).
- Order of work (TDD): ONLY write `server/test/r1-clash.test.js` in this step. Do NOT create or implement `server/src/services/clash.js` yet.
- Run the tests and confirm they fail for the right reason (missing service/module or expected assertion failure — NOT a syntax error).
- Pair every failing/blocking case with a successful/non-blocking case so tests cannot pass trivially.
- Never use `.skip`, `.only`, or `todo`. Never use `Date.now()`; use `server/src/config/clock.js` (`APP_NOW`) for time if needed.
- Never edit `docs/api/`, `server/db/schema.sql`, `server/scripts/seed.js`, `server/package.json`, `server/src/config/env.js`, or any file touched by PR #23 (`app.js`, `middleware/*`, `test/helpers/*`).
- Do NOT run `git commit`; keep the diff small and inspectable for me to review and commit.

Test requirements (`server/test/r1-clash.test.js`):
1. Use `node:test` and `node:assert/strict`, reset the DB via `seedDatabase(pool)` from `../scripts/seed`, and close the pool in `after(() => pool.end())`.
2. Include these exact test names per `docs/api/04-schedule.md`:
   - `R1 clash at 09:00 names Mai and 08:00-12:00`: On `2026-10-24` at `09:00` for `pkg-tn-premium` with Mai (`u-mai`), Tuấn (`u-tuan`), and `room-b` (`Phòng B`), assert `clash === true`, `conflicts` includes Mai (`08:00`–`12:00`), `explanation` mentions `Mai` and `08:00–12:00` (or `08:00-12:00`), and `suggestions` includes open slots (including `14:00`: make-up `13:00`–`14:00` with Mai, shoot `14:00`–`16:00` with Tuấn in Phòng B).
   - `R1 free slot 13:00-14:00 is accepted`: On `2026-10-24` at `14:00` (make-up `13:00–14:00` with Mai, shoot `14:00–16:00` with Tuấn in Phòng B) for `pkg-tn-premium`, assert `clash === false`, `conflicts` is `[]`, `suggestions` is `[]`, and `slot` contains the expected `makeup` and `shoot` details.
   - `R1 cho_coc does not block`: Verify that an overlapping booking with status `'Chờ cọc 30%'` does NOT block staff or room (`clash === false`), whereas an overlapping booking with status `'Đã đặt lịch'` DOES block both staff and room (`clash === true`), and `ignoreBookingId` excludes that booking from blocking itself.
3. Run `node --env-file-if-exists=.env --test test/r1-clash.test.js` in `server/` and report the exact command and failure output.
~~~

Related AI-log entry: `A27-task14-r1`.

Commit evidence: I reviewed `server/test/r1-clash.test.js`, ran the test command manually to confirm the intended `MODULE_NOT_FOUND` failure, and committed `887e189` (`test(R1): add clash check tests`).

### B28-task14-r1-impl - Implement R1 clash check service (Phase 2)

Date: 2026-12-13 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read AGENTS.md, docs/api/04-schedule.md, docs/api/README.md, server/db/schema.sql, server/src/config/clock.js, server/src/db/pool.js, and server/test/r1-clash.test.js before doing anything.

Task: Phase 2 — Implement R1 clash check in `server/src/services/clash.js` to satisfy the committed tests in `server/test/r1-clash.test.js` and the Gate G1 contract in `docs/api/04-schedule.md`.

Constraints (binding):
- Follow AGENTS.md strictly: respond in English; use English only in code and comments (keep exact Vietnamese contract/DB literals unchanged).
- Never edit `server/test/`, `docs/api/`, or `server/scripts/seed.js` merely to make a test pass. If you are blocked by a genuine discrepancy, stop and report it.
- Stack: Node 22, PostgreSQL 17 (`pg` via `server/src/db/pool.js`, parameterized `$1, $2` queries only, no SQL string concatenation/interpolation).
- No new packages or install scripts (`npm ci --ignore-scripts` must work).
- Use `server/src/config/clock.js` (`now()`) if current time is needed; NEVER use `Date.now()`.
- Do NOT modify `server/package.json`, `server/src/config/env.js`, `server/db/schema.sql`, or any file touched by PR #23 (`app.js`, `middleware/*`, `test/helpers/*`).
- Do NOT run `git commit`; keep the diff small and inspectable for me to review.

Implementation requirements (`server/src/services/clash.js`):
1. Validate inputs (`date` YYYY-MM-DD, `time` HH:MM, `packageId`, `makeupArtistId` when `makeup_minutes > 0` with `specialty = 'makeup'`, `photographerId` with `specialty = 'photographer'`, `roomId` matching package `default_room_id` when package uses a room, optional `ignoreBookingId` existence check). Return structured validation errors `{ invalid: fields }` so future Express routes can map them cleanly to `400` `One Error Shape` without depending on `middleware/error.js` yet.
2. Query `studio_settings` (`opens_at`, `closes_at`), `staff_busy_slots` on `work_date`, and `bookings` on `shoot_date` WHERE `status = 'Đã đặt lịch'` ONLY (excluding `ignoreBookingId` if provided). Bookings with `'Chờ cọc 30%'`, `'Đã hủy'`, or `'Hoàn thành'` MUST NOT block.
3. Compute make-up window `[time - makeup_minutes, time)` and shoot window `[time, time + shoot_minutes)`. Check studio opening hours (`resourceId: 'studio'`) and overlaps on `makeupArtistId`, `photographerId`, and `roomId`.
4. Return `{ clash, explanation, conflicts, suggestions }` when `clash: true` (hourly candidate starts inside opening hours where all required resources are free, or `[]` with closing sentence in `explanation`), and `{ clash: false, explanation, conflicts: [], suggestions: [], slot }` when free.

Definition of done:
- `npm ci --ignore-scripts` in `server/` works cleanly.
- `node --env-file-if-exists=.env --test test/r1-clash.test.js` passes offline with all tests green and `git diff -- server/test` empty.
- `npm run seed` run twice in `server/` produces the same starting state.
- Report exact commands, outputs, and any pending items (e.g. `BACKEND.md` checks or `npm test` after PR #23 merges).
~~~

Related AI-log entry: `A27-task14-r1`.

Commit evidence: I reviewed `server/src/services/clash.js`, ran `npm test`, `npm run seed` twice, and `git diff -- server/test` manually, then committed `3cdad8c` (`feat(R1): implement R1 clash check service`), `3072e1d` (PR #24 review fixes), and `780a7d4` (`fix(R1): collapse only contiguous hourly ranges in group explanation`) without altering `server/test/r1-clash.test.js`.

### B23 - Verify the first pass of Task 13 security checks

Date: 2026-12-13 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Carry out the agreed plan for PA4 Task 13. Cover SQL safety in sign-in and in any eligible routes on the reviewed base, startup and Git history checks for secrets, and restrictions on browser origins. Prepare a focused first PR without waiting for Diệp's Task 16. Leave the conversation status filter for a follow-up after Diệp finishes it and I ask you to resume. Handle the work automatically where possible and tell me which steps need my help. Record the work in the project brief and AI log.
~~~

Scope decision: Task 13 is the PA4 tracker item for S1 SQL safety, S2 secret handling and S3 origin restrictions. Diệp owns Task 16, the conversation and chat routes. Her conversation status filter stays deferred. The production catalog route and its service filter were also absent from the reviewed base. The tracker assigns the catalog seed but leaves endpoint ownership unspecified. Check that route and any other request-driven SQL once the corresponding implementation is available.

Checking instructions: Start from reviewed `main` and use Node 22 with a disposable local PostgreSQL 17 database. Install locked dependencies with `npm ci --ignore-scripts`. Test both prescribed S1 input forms in both sign-in fields and confirm that the seeded accounts and valid sign-in still work. Use the real server entry point for absent and blank JWT secrets. Check the profile endpoint with the specified S3 origin and a normal request. Inspect parameter binding, environment placeholders and reachable Git history. Record each result and the coverage limits. Preserve existing tests and report the actual first result of each new test before deciding whether a source fix is needed.

Handoff: Prepare Kiên's S1–S3 checks for Uyên's `BACKEND.md` under Task 28. Submit the first PR to Diệp when publication and review are authorized. Full Task 13 closure depends on the remaining endpoint checks and review.

Related AI-log entry: A23.

Commit evidence: The first pass is based on `c860224`, which contains the merge of the reviewed Express and JWT foundation from PR #23. Three new test files were prepared and verified in the Task 13 checkout. Source and evidence commits are pending Kiên's authorization or manual commits.

### B27-task13 - Verify Task 13 after the Task 16 merge

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Diệp has finished PA4 Task 16, the conversation and chat API. Complete the Task 13 follow-up now. Add and verify the conversation status filter security check on the real API, rerun the available Task 13 checks and record the results in the repository brief and AI log.
~~~

Execution: Use the merged Task 16 route and preserve the original Task 13 checkpoint in its own checkout. For S1, exercise both invalid filter inputs with admin and customer credentials and use valid responses to prove the endpoint is reachable and still enforces customer scope. Recheck S2, S3, the branch history and the course contract. Record any genuine contract discrepancy for separate review and leave missing production routes pending.

Related AI-log entries: A23 for the first pass and A27-task13 for this follow-up.

Commit evidence: Reviewed base 81e1293 contains the PR #26 merge. Kiên authorized Codex to make local commits under his verified Git identity, with a separate test commit per rule and a separate AI-log commit. The verified tests are in e9fb2ff (S1), 9b5604a (S2) and 23a11e8 (S3). The December 13 first-pass entry records the working-tree state on that day. Publication and independent review remain pending.

### B28-catalog - Implement the public catalog and prepare the schedule checks

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Follow the PA4 catalog, daily schedule and S1 plan. Implement GET /api/catalog and write the S1 catalog test before changing the production route. Prepare the GET /api/schedule tests. Wait until I confirm the u-staff3 identifier with the team before changing the schedule contract or production code. Keep this work local and uncommitted.
~~~

Execution: Use the PostgreSQL catalog tables and the documented public JSON shape. Support the optional service filter through bound SQL parameters and keep extras and accessories global. Preserve the existing contract, seed and tests. The user requested that this pass have no commits, so capture the first failing route checks and rerun the same tests after implementation. Retain the Admin schedule checks as a draft until the staff identifier is confirmed.

Verification: Run the focused catalog and S1 tests, the complete offline server suite, two seeds on a disposable database and the strict fresh-seed catalog contract check. Report the status of the remaining integrated contract examples separately.

Related AI-log entry: A28-catalog.

Commit evidence: The starting checkpoint is 56e6a11. The catalog changes and this evidence are in the Task 13 working tree after successful verification.

### B29-schedule - Implement the daily schedule and complete the current S1 checks

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
The team confirmed u-staff3 as Khoa's PA4 staff ID. Update the schedule contract, move the prepared tests into the server suite, implement GET /api/schedule, and run the remaining S1 checks. Keep the work local and uncommitted.
~~~

Execution: Apply the agreed identifier consistently across the daily schedule and clash examples. Record the correction under the contract's Changes heading before running the activated tests and adding production code. Keep Diệp's clash-check implementation in its existing scope. Validate Admin access and the requested calendar date, bind the date in PostgreSQL, and include only confirmed bookings as booking-derived busy blocks.

Verification: Run the activated tests before and after implementation without weakening the assertions. Exercise sign-in, conversation status, catalog service and schedule date, then run the complete server suite, the fresh-seed GET contract examples and the broader checker. Record the checks and any remaining cross-resource failures.

Related AI-log entry: A29-schedule.

Commit evidence: The upstream Task 13 checkpoint is 56e6a11. The contract correction, catalog and schedule code, tests and evidence are verified uncommitted changes in the Task 13 checkout.

### B30-task13 - Prepare the Task 13 review candidate for Uyên

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Uyên is the reviewer. Open the Task 13 pull request for her and give it a detailed description of the work and the decisions behind it.
~~~

Execution: Prepare the candidate against the latest main, preserve the team's merged R1 implementation and confirmed schedule staff identity, and retain the tested catalog, schedule and security changes. Identify the actual reviewer, describe the checks that passed and distinguish the known full-contract failures from the Task 13 checks.

Related AI-log entry: A30-task13.

Commit evidence: The review checkout is based on a7bb971. On December 14, Kiên authorized Codex to make the local Task 13 commits under his verified Git identity, keep the AI log in its own commit, push the review branch and open a PR for Uyên. The tested candidate is in ff31b84 (S1), 9a0d070 (S2), ab44671 (S3), c8104e9 (catalog) and 0d63487 (daily schedule). No merge was authorized.

### B31-task13 - Address the PR #28 review and check ownership overlap

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Continue with Uyên's review of PR #28. Check each point against the current branch and make the changes in Task 13 scope. Tell me where this work actually overlaps a task that Diệp owns.
~~~

Review requirements: Record the missing test-only commit stages for catalog and schedule in the AI log and prepare the corresponding Task 26 disclosure and S2 commands for BACKEND.md. Compare Diệp's current branches and PRs to the Task 13 changes. Address the S1 schedule test placement and S3 preflight coverage. Check whether the remaining observations require changes under the existing contracts.

Scope: Preserve the history and the booking branch. Check the adjacent router mounts, compare the two deposit rounding formulas, and verify which schedule endpoint specifies the Admin-specific 403 text. Retain the Vite proxy behavior.

Related AI-log entry: A31-task13.

Commit evidence: Local review follow-up based on published head 71a533e.

### B32-task13 - Verify compatibility with Diệp's booking PR

Date: 2026-12-14 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Align the Task 13 changes on PR #28 with Diệp's booking changes in PR #29 where they overlap. Check for conflicts, then commit the verified changes and push them to the existing Task 13 pull request.
~~~

Execution: Use the latest PR #29 head from the compatibility check. Compare the router edits and the integer VND deposit calculations. Run the backend suite against the Task 13 branch and against a combined snapshot before publishing the follow-up. Keep the S1 and S3 review tests and the AI log in focused commits.

Related AI-log entry: A32-task13.

Commit evidence: 4361636 (S1 test placement), ad15009 (S3 preflight) and 4c114a1 (catalog rounding).

### B32b-task-audit - Audit PA4 endpoint ownership and close STT 23–24

Date: 2026-12-14 to 2026-12-15 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

PA4 tracker audit covering the 31 active API endpoints in `docs/api/README.md` against the live team sheet (`1notoPKMu2usG3SHEpCWJMWzQ__B2jPI5qgPeySQx54k`). On 2026-12-14, the initial prompt metadata recorded `gpt-6.2-astra` before substantive answers ran on `gpt-6.2-sol`.

Prompt:

~~~text
Check which PA4 tasks assigned to Kiên in the live tracker can be completed without waiting on dependencies. Compare all 31 active API endpoints in docs/api/README.md against the PA4 tracker to identify missing or implicit route assignments, and draft a Vietnamese message for Diệp proposing owners and dependencies. On the updated tracker, verify whether merged PR #28 covers STT 23 (GET /api/catalog) and STT 24 (GET /api/schedule), mark both complete if satisfied, and list any remaining unblocked task ready to start.
~~~

Execution decisions: Do not treat G11 as explicitly assigned until it appears as a tracker row. After confirming merged PR #28 covers both STT 23 and STT 24 (including confirmed-booking inclusion and pending/cancelled exclusion), update both rows to status `Hoàn thành` (dependency indicator `Đã xong`). Recorded on 2026-12-21 from the 2026-12-14–15 session records.

Related AI-log entry: A32b-task-audit. No source commit for this audit and tracker update.

### B57-r2-r3-tests - Set up branch and write R2 booking and R3 pricing tests (Phase 1)

> Provenance: renumbered from `B29-r2-r3-tests` / `A28-r2-r3-bookings`; the log/brief draft was saved in local git stash `023aa51` on 2026-12-15 21:08:50 +0700 and committed on 2026-12-21 without backdating. The R2/R3 code and test commits (`562ccc5`..`cd90e90`) were committed on 2026-12-14 and are already on `main`.

Date: 2026-12-14 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read DUKStudio/AGENTS.md, DUKStudio/docs/api/README.md, DUKStudio/docs/api/05-bookings.md, DUKStudio/docs/api/03-chat.md, and DUKStudio/server/db/schema.sql before making any edits. Respond and write all code, comments, and test descriptions in English (keep exact Vietnamese contract/UI literals unchanged).

Task (Phase 1 - Branch Setup & Tests Only):
1. Run `git fetch origin` and switch to a new branch `diep/r2-r3-bookings` created from `origin/main` (do not modify `main` or rewrite shared history).
2. Write `server/test/r2-booking.test.js` and `server/test/r3-pricing.test.js` aligned strictly with `docs/api/05-bookings.md` and `docs/api/README.md` (no `.skip`, `.only`, or `todo`):
   - R2 & Booking Endpoints (`r2-booking.test.js`): Verify every behavior, status code, role/ownership rule, error shape, and response field defined in `docs/api/05-bookings.md` (§0-§5) and `docs/api/README.md` (§3-§4) for `POST /api/bookings`, `GET /api/bookings`, `GET /api/bookings/:id`, `PATCH /api/bookings/:id`, and `POST /api/bookings/:id/final-link`.
   - R3 (`r3-pricing.test.js`): Verify server-side pricing per `docs/api/05-bookings.md` (§1) and `AGENTS.md` (fixed-price package `pkg-tn-premium`, per-person package `pkg-ky-yeu`, integer VND money values, and rejecting or ignoring client-supplied price fields).
3. Do NOT implement `server/src/routes/bookings.js` yet.
4. Run `npm test` in `DUKStudio/server` to demonstrate the intended failures for the new tests while existing tests pass.
5. Do NOT run `git commit`, `git push`, or `git merge`. Summarize the created tests and observed failures for review.
~~~

Related AI-log entry: `A63-r2-r3-bookings`.

Commit evidence: I created `diep/r2-r3-bookings` from `origin/main`, wrote the tests first, ran `npm test` to confirm `59` existing tests passed and `11` new tests failed with `404`, and committed `562ccc5`, `640db7e`, `be775cb`, `bb5cd79`, `689b490`, `4d2f484`, and `b7731a5`.

### B58-r2-r3-impl - Implement bookings routes and run acceptance checks (Phase 2)

> Provenance: renumbered from `B30-r2-r3-impl` / `A28-r2-r3-bookings`; the log/brief draft was saved in local git stash `023aa51` on 2026-12-15 21:08:50 +0700 and committed on 2026-12-21 without backdating. The R2/R3 code and test commits (`562ccc5`..`cd90e90`) were committed on 2026-12-14 and are already on `main`.

Date: 2026-12-14 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Prompt:

~~~text
Read DUKStudio/AGENTS.md, DUKStudio/docs/api/README.md, DUKStudio/docs/api/04-schedule.md, DUKStudio/docs/api/05-bookings.md, DUKStudio/server/db/schema.sql, and the committed tests in `server/test/r2-booking.test.js` and `server/test/r3-pricing.test.js`. Respond and write all code and comments in English (keep exact Vietnamese contract/UI literals unchanged).

Task (Phase 2 - Contract Implementation & Acceptance Verification):
1. Do NOT edit, skip, or weaken any file in `server/test/` or `docs/api/`.
2. Implement `server/src/routes/bookings.js` and mount `/api/bookings` in `server/src/app.js` so all endpoints in `docs/api/05-bookings.md` conform strictly to `docs/api/05-bookings.md` and `docs/api/README.md`, enforcing R2 (agreed proposal and one booking per conversation), R3 (server-side integer VND pricing), R1 reuse (`checkClash` with `ignoreBookingId`), parameterized `pg` queries, `requireAuth`/`requireRole`, and strict Zod validation.
3. Run acceptance checks in `DUKStudio/server`: `npm run seed` twice, `npm test`, and `git diff -- server/test`.
4. Do NOT run `git commit`, `git push`, or `git merge`. Report the changed files, commands executed, and exact test/seed outputs for review and Gate G2 handover to Uyên.
~~~

Related AI-log entry: `A63-r2-r3-bookings`.

Commit evidence: I implemented `server/src/routes/bookings.js`, mounted it in `server/src/app.js`, verified `npm run seed` twice and `npm test` (`72/72` passed), and committed `170978e` and `cd90e90` separately.

### B33-task26 - Implement the G11 Superadmin API

Date: 2026-12-15 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

PA4 tracker STT 26 covers G11, the Superadmin account directory and studio settings. The four operations are `GET /api/admin/accounts`, `POST /api/admin/accounts`, `GET /api/admin/settings` and `PUT /api/admin/settings`, as specified in `docs/api/10-admin.md`. The current tracker numbering assigns STT 26 to G11. Earlier entries referring to a task numbered 26 retain their historical meaning.

Prompt:

~~~text
Implement all four Superadmin endpoints for PA4 Task 26 according to the API contract. Write the tests first and run them again after implementation. Verify that the task is complete and, if it is ready, open a pull request for Nguyễn Thanh Hạ Uyên to review. Record the brief and AI log using the write-ai-evidence workflow. Update the team tracker after completing the implementation.
~~~

Execution decisions: Use a dedicated branch from `914800e`, the shared Express validation and error handling, and the existing database tables. Keep the relative API paths, avoid changes to the contract or seed, and use the application clock for timestamps. Verify Superadmin access, field-level errors, duplicate accounts, password storage and sign-in, and saved settings. Kiên explicitly authorized the Task 26 test, implementation and evidence commits after the red run.

Acceptance checks: Run the G11 HTTP tests against a disposable PostgreSQL 17 database before and after implementation. Run the full offline server suite and the course contract checker. Distinguish the four G11 routes from outstanding integration across other resources. Route-specific findings belong with this task, and the review request does not authorize merging.

Related AI-log entry: A33-task26. Test-only commit `b4657ac` precedes implementation commit `85664cf`.

### B34-task20 - Implement S5 preview upload and download

Date: 2026-12-15 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

PA4 tracker STT 20 covers S5. The operations are `POST /api/staff/jobs/:id/previews` and `GET /api/previews/:id`, as specified in `docs/api/08-jobs.md`.

Prompt 1 (tests only):

~~~text
Task 20 (S5 upload). Write ONLY tests in server/test/s5*.test.js. Do not touch server/src, docs/api, the seed or the schema, and do not run git commit.
Read docs/api/ (upload and preview download endpoints), server/test/helpers and AGENTS.md first.
Every test name starts with "S5". Each failing-path test is paired with a successful request, so it cannot pass just because of a 404.
Cover these cases:
1. A real JPEG, PNG and WebP uploaded by the assigned staff is accepted (201). The stored file name is a randomUUID inside UPLOAD_DIR, not under server/src.
2. A file exactly at the 5 MB limit is accepted, and a file 1 byte over is rejected with 413 or 400.
3. An HTML file named photo.jpg with declared type image/jpeg is rejected (magic bytes).
4. A real JPEG named "../../index.js" is accepted but stored under a generated name, and nothing is written outside UPLOAD_DIR.
5. After every rejected upload, UPLOAD_DIR contains no leftover files.
6. A non-assigned staff, a customer, and no token get 403 or 401 on upload.
7. Preview download is allowed for the booking's customer, the assigned staff and an admin. It returns 403 or 404 for customer2 and a non-assigned staff, and 401 without a token.
8. The download response has an image Content-Type and X-Content-Type-Options: nosniff.
Run the tests and show me that they fail for the right reason (a missing endpoint or missing behavior, not a syntax error). No .skip, .only or todo.
~~~

Prompt 2 (implementation):

~~~text
The S5 tests are committed. Implement routes/uploads.js (use multer with memory storage and a 5 MB limit, validate magic bytes for JPEG/PNG/WebP, save as crypto.randomUUID() inside UPLOAD_DIR read from the env module, check assigned-staff permission inside the query, no SQL string concatenation). Mount it in app.js. Do NOT edit anything under server/test. Run the same S5 tests unchanged until they pass, then run the full npm test. Do not run git commit.
~~~

Execution decisions: Work on `uyen/pa4-task-20-s5`. Run the tests against the disposable PostgreSQL 17 database before and after implementation. Keep the contract, seed and schema unchanged. Use the application clock for upload timestamps and read `UPLOAD_DIR` only through the env module. The agent does not commit, so the contributor commits the test before the implementation.

Acceptance checks: The S5 tests fail only because the routes are missing, then pass unchanged, and the full offline suite passes. No test contains `.skip`, `.only` or `todo`. A contract check of `08-jobs.md` and review by Nguyễn Đình Trung Kiên remain outstanding.

Related AI-log entry: A34-task20. Test commit `e1c7faa` precedes implementation commit `34ead80`.

### B35-task20 - Fix the PR #32 review of the S5 upload

Date: 2026-12-15 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

A reviewer wrote a static review of PR #32 for PA4 tracker STT 20. It reported three required fixes (preview id generation, a blank `UPLOAD_DIR`, a file cleanup gap), suggested extra tests and a `08-jobs.md` contract check, and noted two minor points.

Prompt:

~~~text
Check this review and fix, explain in Vietnamese
~~~

The full review text was pasted after this prompt. The prompt does not restate it here.

Execution decisions: Reproduce each claim before editing. Keep the eight committed S5 tests unchanged and add the new regression tests in a separate file. Run them red, then fix `server/src/routes/uploads.js` and `server/src/config/env.js`. Keep the contract, seed and schema unchanged. The agent does not commit, so the contributor commits the tests before the code.

Acceptance checks: The new tests fail only for the reported defects, then pass unchanged. The full offline suite passes, and `contract-check --only 08-jobs.md` is run on a freshly seeded server. Claims that cannot be reproduced or tested are recorded as such.

Related AI-log entry: A35-task20. Test commit `90f2fba` precedes fix commit `f4d6950`.

### B36-task20 - Fix the round 2 review of the S5 upload

Date: 2026-12-15 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

Diệp posted a second review on PR #32 and requested changes. It asked for an `UPLOAD_DIR` startup guard, NUL byte handling in ids, extra defensive checks in `uploads.js`, seven more test cases, and a two-step workflow with a real commit between the tests and the code.

Prompt:

~~~text
Diep had re-reviewed, you check and fix follow her suggestion.
~~~

Execution decisions: Read the review from the pull request. Work in two steps. First append only tests, run them red and stop so the contributor can commit. Then change only `server/src/config/env.js` and `server/src/routes/uploads.js`. Keep all existing assertions, the contract, seed and schema unchanged, and add no `409` status check. The agent does not commit.

Acceptance checks: The new tests fail only for the reported defects before the code change and all pass after it. `git diff -- server/test` against the test commit is empty. The full offline suite passes, and `contract-check --only 08-jobs.md` is run in normal and `--strict-values` modes on a freshly seeded server, with the Task 27 failures explained.

Related AI-log entry: A36-task20. Test commit `0c25565` precedes fix commit `ee01137`.

### B54-task17-r7-s4 - Implement and verify R7 reschedule/cancel rules, S4 ownership guards, and PR #33 review fixes

> Provenance: renumbered from `B37-task17-r7-s4` / `A37-task17-r7-s4` when merged on 2026-12-21; original commit `377fc0d` (2026-12-16 11:05:30 +0700).

Date: 2026-12-15 to 2026-12-16 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4.

Prompt:

~~~text
1. Pull origin/main, read AGENTS.md and the API contracts, and implement R7 (Admin reschedules booking -> run R1 at the new time, clash rejected with reason; cancelling a booking frees staff and room) and S4 across every booking endpoint: customer2 cannot read, refund deposit, or select photos of GS-1024; linh cannot create/reschedule/cancel a booking or add a file link; staff3 cannot update job GS-1024; missing token -> 401; lists only return what the caller is allowed to view. Ownership checks must be inside the query or before reading data (record in AI-LOG).

2. Follow AGENTS.md (write tests first, then implement), verify test completeness against the contracts, security, naming conventions, and business rules, and summarize what changed, what was fixed, and manual testing instructions.

3. Pull the latest main, verify Kiên's PR #33 review findings, decide which issues to fix, implement the fixes following AGENTS.md, and re-verify.
~~~

Execution decisions: Follow strict TDD with failing test commits preceding implementation/fix commits (`edc167d` -> `ee88e4b`, `3690733` -> `04fb6b8`, `a2ba4a3` -> `d206364`, `34dba6e` -> `7884737`). Enforce ownership and role checks inside SQL queries or before reading target records (`bookings`, `conversations`, `jobs`). Keep `docs/api/`, `server/db/schema.sql`, `server/scripts/seed.js`, and existing tests unchanged. Merge `origin/main` (PR #32) into `diep/r7-s4-bookings` (`92181b0`) and address valid PR #33 review findings.

Acceptance checks: Both `server/test/r7-reschedule-cancel.test.js` (6 tests) and `server/test/s4-ownership.test.js` (8 tests) pass after the final fix, covering terminal booking reschedule/cancel guards, reminder cancellation, `POST /api/schedule/clash-check`, `__proto__` input rejection, pre-read ownership/role isolation, staff jobs API, and NUL-byte (`%00`) `404` handling.

Related AI-log entry: A60-task17-r7-s4. Test commits `edc167d`, `3690733`, `a2ba4a3`, `3e40297`, `34dba6e` precede fix/feature commits `ee88e4b`, `04fb6b8`, `d206364`, `7884737` (merged into `main` at `cbe8d93`).

### B37-task18 - Implement R5 gallery photo selection and R6 centralized booking state machine

Date: 2026-12-16 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Neon.

PA4 tracker STT 18 covers R5 (`POST /api/gallery/:id/select`) and R6 (single booking state-transition table in `server/src/services/booking-state.js` and `POST /api/gallery/:id/receive`). Although the tracker places Task 18 after Gate G3, Tasks 18 and 21 (`routes/payments.js`) had a circular dependency, so Diệp confirmed executing Task 18 first on a clean branch from `origin/main` (`505d269`) while leaving only the live `POST /api/payments/remaining` HTTP assertions for after Task 21 mounts payment routes.

Prompt 1 (readiness check & execution plan):

~~~text
Read AGENTS.md first, verify whether current origin/main is ready for Task 18 (R5 gallery photo selection and R6 single booking state-transition table in services/booking-state.js with POST /api/gallery/:id/select and POST /api/gallery/:id/receive, testing illegal status jumps paired with valid steps), and prepare a plan.
~~~

Prompt 2 (clarifying circular dependency with Task 21):

~~~text
Tasks were re-sequenced because Task 18 and Task 21 depend on each other; confirm whether Task 18 can be completed before Task 21.
~~~

Prompt 3 (strict TDD execution, iterative self-review, and authorized commits):

~~~text
Execute the plan step by step. Commit after each step, self-review test completeness, contract compliance, security, naming, and business logic; add regression tests before fixing any found issue; follow AGENTS.md strictly with test-first commits and 5-7 minute spacing between test and code commits; prepare a final report and manual testing guide.
~~~

Prompt 4 (authorized push and PR creation):

~~~text
After checks finish, push the branch and create a PR with a detailed description for Kiên to review.
~~~

Execution decisions: Branch `diep/r5-r6-gallery-state` from `origin/main` (`505d269`). Update `docs/api/09-gallery.md` (`{{proposal:latest}}` in fresh-seed setup) first in a dedicated contract commit. Run strict test-first cycles with real HTTP assertions and empty `git diff -- server/test` checks after each implementation step: (1) R5 tests -> `POST /api/gallery/:id/select` + initial `services/booking-state.js`; (2) R6 tests -> full `BOOKING_TRANSITIONS` table in `services/booking-state.js`, `POST /api/gallery/:id/receive`, and `routes/bookings.js` refactor; (3) iterative self-review regression tests (`r5-r6-review.test.js`) -> hardening fixes (`fix(R5,R6)`). Keep existing committed tests, schema, seed, `server/.env`, and `routes/uploads.js` unchanged, and keep all documentation, comments, commit messages, and responses in English per `AGENTS.md`. Diệp explicitly authorized the commits, push, and PR for Trung Kiên's review (no self-merge).

Acceptance checks: Every test file fails red before its implementation commit and passes unchanged afterward. Full `npm test` (`135/135`) passes offline after a clean `npm ci --ignore-scripts`, double `npm run seed` produces identical row counts across all 23 tables, `tools/contract-check.mjs` passes on `09-gallery.md` (`11/11`) and `05-bookings.md` (`17/17`), and no test contains `.skip`, `.only`, or `todo`.

Related AI-log entry: A37-task18. Contract commit `00c0b76`; R5 test `6f0ae89` -> R5 impl `0668158`; R6 test `f5e9e75` -> R6 impl `0dc9a22`; review test `f2caede` -> review fix `051f896`.

### B38-task21a - R4 and R8 deposit checkout and VNPay return

Date: 2026-12-16 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

PA4 tracker task 21a covers the 30% deposit: rule R4 (the slot is held only after a successful deposit) and rule R8 (the server verifies the VNPay return itself).

Prompt 1 (tests only):

~~~text
Task 21a (R4 + R8, 30% deposit). Read AGENTS.md, docs/api/06-payments.md, server/src/services/vnpay.js, server/db/schema.sql and server/test/helpers.
Write ONLY tests, in server/test/r4-deposit.test.js and server/test/r8-vnpay-return.test.js, with these names:
- R4 deposit success holds the slot
- R4 slot taken in the meantime stays cho_coc and says why
- R4 failed payment changes nothing
- R8 tampered amount is refused
- R8 missing signature is refused
- R8 same result twice is applied once
Also cover: amount comes from the booking, non-owner gets 403, unknown booking 404, missing fields 400, second active deposit 409. Pair every refusal with a successful request.
Sign test callbacks with a dummy VNP_HASH_SECRET. Do not edit source code, the contract, the seed or existing tests. Do not commit.
Run the new tests and show that they fail for the right reason (missing behavior, not syntax or setup errors).

Explain in Vietnamese
~~~

Prompt 2 (foundation):

~~~text
Make only the shared foundation changes needed for docs/api/06-payments.md:
- server/db/schema.sql: add the payments columns and statuses the contract requires (expiry, provider pay date, expired, received_late, reconciliation_pending, captured_extra).
- server/src/config/env.js: expose VNP_TMN_CODE, VNP_HASH_SECRET, VNP_URL and VNP_RETURN_URL. No hardcoded secrets or fallbacks.
Do not edit tests or routes. Do not commit. Run the existing test suite and report the results.
~~~

Prompt 3 (implementation):

~~~text
Implement POST /api/payments/deposit and POST /api/payments/vnpay/return for deposits, following docs/api/06-payments.md, in server/src/routes/payments.js and mount it in app.js.
Requirements: owner only; amount from the booking; one active checkout per booking and type (409); payment deadlines use real time, not APP_NOW; verify signature, txn_ref and amount before any change; one DB transaction with locking compatible with the reschedule path in bookings.js; on success rerun checkClash, then create jobs and the reminder, or record paid_unapplied with suggestions; replay returns already_applied.
In bookings.js change only what is needed: return activePayment and latePayments, and move the reminder due-time logic into a shared service.
Never edit server/test, docs/api or the seed. If a test looks wrong, stop and tell me. Do not commit. Run the full test suite and report.
~~~

Execution decisions: Work on `uyen/task-21a-deposit`. Commit the tests before any source change. Keep the contract and seed unchanged and change the schema only in `server/db/schema.sql`. The agent does not commit new work. Remaining-balance payment is out of scope.

Acceptance checks: The new tests fail only because the deposit route is missing, then pass unchanged, and the full suite passes. `git diff -- server/test` against the test commit is empty. A run on Node.js 22, a contract check of `06-payments.md`, a real sandbox payment and a review remain outstanding.

Related AI-log entry: A38-task21a. Test commits `faf003f` and `0f8477a` precede implementation commits `c057631` and `ec1a651`.

### B39-task28a - Connect Batch 1 client screens (G1–G6, G10–G11) to the real PA#4 API

Date: 2026-12-16 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (High).

PA4 tracker STT 28a (Batch 1 client integration in `Trang tính2` of the team tracker) connects `client/src` for steps G1–G6 and G10–G11 (Auth, Catalog, Chat, Schedule/Clash-check, Bookings, and Superadmin Accounts/Settings) to the merged Express API on `origin/main` (`7675834`), deferring G7–G9 (payments, reminders, staff jobs, and gallery) to STT 28b and `client/dist/` rebuilding to STT 29.

Prompt 1 (context review and Task 28a planning):

~~~text
Read the project links note, the updated course documents in docs/, the PA1–PA3 context and parent milestone folders, and the team tracker. Prepare an execution plan for PA4 tracker task 28a (Batch 1 client-to-API integration for G1–G6 and G10–G11), identifying which steps can be automated and which steps require manual execution.
~~~

Prompt 2 (automated execution, authorized commits/push/PR, and log update):

~~~text
Execute the automatable steps of the Task 28a plan, stop with clear instructions for any step that requires manual execution, record the brief and AI log entries following the AI-evidence logging workflow, and proceed with the Part B commits, push, and PR creation as authorized.
~~~

Execution decisions: Branch `kien/pa4-task-28a-client-api` from `origin/main` (`7675834`) after stashing uncommitted PR #24–#29 review-log edits that sat on `kien/pa4-task-09-10`. Modify only Batch 1 `client/src` modules; keep `server/`, `docs/api/`, `mock/`, and tracked `client/dist/` untouched. Following the contributor's explicit authorization of Part B, commit `client/src` first (`6c62939`), then commit `brief.md` and `AI-LOG.md` separately, push the branch, and open a PR into `main` for Nguyễn Thanh Hạ Uyên's review (no self-merge; updated from the tracker's default `Bích Diệp` entry per the contributor's direction).

Acceptance checks: Relative `/api/...` requests and `Authorization: Bearer` headers throughout; `401` clears stored session and redirects to `/login` with an expiry notice (including after `JWT_SECRET` rotation); Vite production build succeeds with zero hardcoded backend URLs; live PostgreSQL 17.12 + Express + browser G1–G6/G10–G11 walkthrough, `JWT_SECRET` rotation test, and post-restart persistence pass on Node 22.23.5; Nguyễn Thanh Hạ Uyên's review of PR #37 remains pending.

Related AI-log entry: A40-task28a. Implementation commit `6c62939` precedes the `log:` commits on `kien/pa4-task-28a-client-api` (PR #37).

### B40-task28a-review - Verify and address Uyên's PR #37 review

Date: 2026-12-16 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt:

~~~text
Read the updated PA#3–PA#6 documents and project context, verify Nguyễn Thanh Hạ Uyên's review on PR #37 for PA4 tracker task 28a (G1–G6 and G10–G11) against the contract and code, reproduce the reported customer paths where possible, and fix justified findings. After the fix, push the update to the PR and reply asking Uyên to review again. Record the work in brief.md and AI-LOG.md using the write-ai-evidence workflow.
~~~

Review decision: The blocker is valid. `server/src/app.js` does not mount `GET /api/reminders`, and `MyBookingsPage.jsx` previously awaited `GET /api/bookings` and `GET /api/reminders` in one `Promise.all`, so the reminders `404` sent the entire customer landing page to its error state. Bookings now load independently; the reminders section shows its own error and retry. The G7 payment redirect note is valid but deferred to Task 28b, which owns G7–G9.

Checks: Vite production build passed on Node.js 24.21.0 (65 modules); tracked `client/dist/` output was restored after the build. `git diff --check` passed. Browser walkthrough against the PA#3 mock simulated `GET /api/reminders` returning `404`: Linh signed in, saw her booking list and a retryable reminder-only error, then opened `GS-1024` after it was created through mock proposal/agreement calls. G3 also passed against the mock: Linh submitted a new inquiry (`c-linh-06`) and sent a customer-side message visible in the thread. This did not exercise Express/PostgreSQL; the host has no PostgreSQL service or Docker CLI, and its Node.js is v24 rather than v22.

Execution decision: Preserve the pre-existing untracked `SELF_ASSESSMENT_REPORT.md`. The requester authorized the code and evidence commits, pushing the branch, and replying on PR #37 to request Uyên's review of the new head. No merge was requested. The payment redirect finding belongs to task 28b (G7–G9) and stays deferred from this 28a fix.

Related AI-log entry: A41-task28a-review. Commit evidence: `d8a13a6` (`fix(client): isolate booking load from reminders`) contains the focused source fix. The requester authorized publishing it and asking Uyên to review the updated PR; the AI-log records the completed publication and reply.

### B55-task18-review - Merge origin/main (PR #33) and add S4 gallery ownership tests

> Provenance: renumbered from `B38-task18-review` / `A38-task18-review` when merged on 2026-12-21; original commits `7f079bc` and `985886d` (2026-12-16 11:22 +0700).

Date: 2026-12-16 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen.

Follow-up review pass on PR #35 (`tkien-ngdinh`) after PR #33 (`R7/S4`) merged into `origin/main` (`cbe8d93`). Kiên flagged: (1) merge conflicts in `server/src/app.js` and `server/src/routes/bookings.js` (Express router wiring and booking route/auth integration layer — valid and blocking, should fix), (2) missing `server/test/s4-gallery-ownership.test.js` (`S4`-prefixed HTTP ownership tests for `/api/gallery/:id/select`, `/api/gallery/:id/receive`, `/api/staff/jobs/:id/previews`, and `/api/previews/:id` at the HTTP integration test layer under parallel STT 17 allocation — valid and blocking, should fix), (3) strict isolation from PR #34 (`schedule.js`, `clash.js`, `s4-ownership.test.js` at the schedule route, clash service, and ownership test layers — valid boundary, keep untouched), and (4) the earlier non-blocking Task 21 handoff note on `routes/payments.js` (payment route layer — out of scope for Task 18, do not fix in PR #35).

Prompt 1 (review triage, layer verification, and fix/skip decision):

~~~text
Inspect Trung Kiên's PR #35 review feedback (merge conflicts in server/src/app.js and server/src/routes/bookings.js after PR #33, missing S4 ownership tests in server/test/s4-gallery-ownership.test.js, strict isolation from PR #34 files schedule.js/clash.js/s4-ownership.test.js, and the Task 21 routes/payments.js handoff note). Verify which layer each item belongs to and whether it should be fixed in PR #35 under the rubric and AGENTS.md.
~~~

Prompt 2 (clean scoped fix decision):

~~~text
Apply only the confirmed in-scope fixes cleanly: merge origin/main (cbe8d93) across server/src/app.js and server/src/routes/bookings.js, add server/test/s4-gallery-ownership.test.js, keep PR #34 files unchanged against origin/main and Task 21 routes/payments.js untouched, and verify with npm test and contract checks.
~~~

Execution decisions: Merge `origin/main` (`cbe8d93`) via `--no-commit --no-ff` into `diep/r5-r6-gallery-state` (`3196eb4`), keeping both `createGalleryRouter` (`/api/gallery`) and `createJobsRouter` (`/api/staff/jobs`) in `server/src/app.js`, and combining PR #33's `\0` check, minimal pre-read auth query, and role-specific `403` messages on `GET /api/bookings/:id` with PR #35's centralized `services/booking-state.js` integration (removing the duplicate pending-reminder delete on cancel) in `server/src/routes/bookings.js` (`e355b2a`). Add `server/test/s4-gallery-ownership.test.js` as a dedicated test commit (`50ec91f`) after fixing its preview download path to `/previews/<id>` for `startApp(t)`.

Acceptance checks: `s4-gallery-ownership.test.js` passes `4/4`; full `npm test` passes `153/153` (`0` failed, `0` skipped, `0` todo); `tools/contract-check.mjs` passes on `09-gallery.md` (`11/11` normal; `9/11` `--strict-values`, all 8 gallery endpoint examples pass strictly), `05-bookings.md` (`17/17` normal), and `08-jobs.md` (`5/5` normal); zero conflict markers and zero diff against `origin/main` on `schedule.js`, `clash.js`, and `s4-ownership.test.js`.

Related AI-log entry: A61-task18-review. Merge commit `e355b2a`; S4 gallery test commit `50ec91f`.

### B56-g5-clash-check - Implement and harden G5 POST /api/schedule/clash-check (R1)

> Provenance: renumbered from `B41-g5-clash-check` / `A42-g5-clash-check` when merged on 2026-12-21; original commits `5044844` and `d91a3be` (2026-12-17 11:36:26 +0700).

Date: 2026-12-16 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen.

Task G5 wires `POST /api/schedule/clash-check` to the R1 clash service (`server/src/services/clash.js`, merged in PR #24), validates `ignoreBookingId` self-exclusion, and enforces `docs/api/04-schedule.md` and `AGENTS.md` security and validation rules. After PR #33 (`diep/r7-s4-bookings`) merged into `origin/main` (`cbe8d93`), Trung Kiên's PR #34 review and follow-up confirmed that `origin/main`'s `server/src/routes/schedule.js` already resolved the route overlap, unknown-field allowlist (`CLASH_CHECK_ALLOWED_FIELDS`), and strict `403` message, leaving NUL-byte (`\0`) and inapplicable-field (`makeupArtistId` / `roomId`) validation in `server/src/services/clash.js` plus HTTP regression coverage in `server/test/r1-schedule-clash.test.js`.

Prompt 1 (readiness check and implementation planning):

~~~text
Read AGENTS.md first, then inspect origin/main and confirm whether the repository is ready to implement Task G5 (POST /api/schedule/clash-check calling services/clash.js from PR #24, including the seeded Mai 09:00 clash and ignoreBookingId self-exclusion). Provide a concrete step-by-step plan covering branch setup, red-first R1 HTTP tests, route wiring in server/src/routes/schedule.js, contract verification, and cross-review expectations.
~~~

Prompt 2 (TDD implementation, self-review, and verification):

~~~text
Execute Task G5 step by step in strict accordance with AGENTS.md: branch from origin/main, write HTTP integration tests in server/test/r1-schedule-clash.test.js covering 401/403 RBAC, the seeded 09:00 Mai clash and open slot suggestions, free slots including packages without make-up or room, ignoreBookingId self-exclusion and unknown booking 400s, and 400 field validation errors. Verify the tests fail red with 404 before implementing POST /api/schedule/clash-check in server/src/routes/schedule.js, then self-review against docs/api/04-schedule.md, security rules, variable naming, and business logic, and verify with npm test, double npm run seed, and tools/contract-check.mjs. Leave AI-LOG.md and brief.md untouched for a separate log pass.
~~~

Prompt 3 (PR #34 review triage, layer verification, and clash.js hardening):

~~~text
Inspect Trung Kiên's PR #34 review and post-PR-#33 follow-up comment on GitHub, verify every finding against AGENTS.md, docs/api/04-schedule.md, the PA4 rubric, and origin/main (cbe8d93), and identify which architectural layer each issue belongs to and whether it should be fixed. Then rebase diep/g5-clash-check onto origin/main keeping origin/main's server/src/routes/schedule.js, write red-first tests in server/test/r1-schedule-clash.test.js for NUL bytes (\0) in string IDs, non-empty inapplicable makeupArtistId/roomId rejection paired with undefined/null/"" positive controls, unknown body keys, __proto__, non-object arrays, and exact 403 message parity, and fix server/src/services/clash.js while keeping PR #34 strictly isolated from PR #35.
~~~

Execution decisions: Initial implementation created `server/test/r1-schedule-clash.test.js` (`baca168`) and `POST /clash-check` in `server/src/routes/schedule.js` (`db8579f`, matching `'Invalid clash check payload'` from `04-schedule.md`). After PR #33 merged into `origin/main` (`cbe8d93`), rebased `diep/g5-clash-check` onto `cbe8d93` keeping `origin/main`'s `server/src/routes/schedule.js`, committed red-first regression tests (`c1116e3`), and hardened `validateAndLoadContext` in `server/src/services/clash.js` (`129a0a9`) to reject `\0` before `db.query` and reject non-empty inapplicable `makeupArtistId` / `roomId` while preserving `undefined`, `null`, and `""` for `ClashCheckPanel.jsx` and `PATCH /api/bookings/:id`. Kept `AI-LOG.md`, `brief.md`, `schema.sql`, `seed.js`, and PR #35 files untouched during PR #34.

Acceptance checks: Red runs failed as intended before each implementation (`5/5` `404` before `db8579f`; `2/8` `500 !== 400` and `200 !== 400` before `129a0a9`). Final `npm test` passed `143/143` across `12` suites (`11/11` in `r1-clash.test.js` and `r1-schedule-clash.test.js`, `0` skipped, `0` todo); `npm run seed` succeeded twice consecutively; `tools/contract-check.mjs --only 04-schedule.md` passed `9/9` normal and `8/9` `--strict-values` (`403` strictly matched; shared `401` message in `auth.js` unchanged); `git diff --stat origin/main..HEAD` at `129a0a9` touched only `server/src/services/clash.js` and `server/test/r1-schedule-clash.test.js`.

Related AI-log entry: A62-g5-clash-check. Pre-rebase `baca168` / `db8579f`; rebased PR #34 commits `b08930c`, `c1116e3`, and `129a0a9`, merged into `main` via `047deb0`.


### B41-task21b - R4 and R8 70% remaining payment and its VNPay return

Date: 2026-12-17 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

PA4 tracker task 21b covers the 70% remaining payment: rule R4 (the amount comes from the booking), rule R6 (the balance can be paid only after the shoot is done and photos are selected) and rule R8 (the server verifies the VNPay return itself).

Prompt 1 (tests only):

~~~text
Task 21b (R8 + R4, part 2: 70% remaining payment). Write ONLY tests in server/test/r4-remaining.test.js. Do not touch server/src, docs/api, the seed or the schema, and do not run git commit.
Read docs/api/06-payments.md, server/src/routes/payments.js, server/src/services/booking-state.js, server/test/r4-deposit.test.js, server/test/r8-vnpay-return.test.js and server/test/helpers first.
Every test name starts with "R4" or "R8". Each refusal test is paired with a correct request, so it cannot pass just because of a 404.
Cover these cases:
1. POST /api/payments/remaining on a booking that is shot and has photos selected returns a VNPay URL, and the amount is computed by the server (1.260.000 VND for GS-1024).
2. R6 guard: remaining payment before the shoot is done returns 409, and before photos are selected returns 409. Each case is paired with the valid step.
3. A booking in Chờ cọc 30% or already fully paid returns 409.
4. A request body that carries an amount or a status is ignored or rejected.
5. Only the booking's customer can pay (customer2 gets 403 or 404, no token gets 401).
6. The vnpay/return with a valid signature, correct amount and txn_ref for the remaining payment marks the booking as fully paid.
7. A tampered amount or a missing signature is refused and changes nothing.
8. The same return delivered twice is applied once, and the second call is not a 500.
9. A failed or cancelled return changes nothing.
Run the tests and show me that they fail for the right reason (the endpoint is missing, not a syntax error). No .skip, .only or todo.

explain in Vietnamese
~~~

Prompt 2 (implementation):

~~~text
The Task 21b tests in server/test/r4-remaining.test.js are committed. Implement POST /api/payments/remaining in server/src/routes/payments.js. Reuse the existing VNPay return and idempotency flow from the deposit payment. Call the R6 check in services/booking-state.js before creating the transaction, with no duplicated transition rules. The amount comes from the booking, as integer VND. Use query parameters only. Do NOT edit anything under server/test or docs/api. Run the same tests unchanged until they pass, then run the full npm test. Do not run git commit.
~~~

Execution decisions: Work on `uyen/task-21b-remaining`. Commit the tests before any source change. Change only `server/src/routes/payments.js` for the implementation, and keep the contract, seed and schema unchanged. The agent does not commit new work. A test error found after the implementation was reported first, and the requester then asked for the fix as a separate test commit.

Acceptance checks: The new tests fail only because the remaining route is missing, then pass, and the full suite passes. No test contains `.skip`, `.only` or `todo`. A run on Node.js 22, the contract check of `06-payments.md`, a real sandbox payment, the Admin `reconciliationPayments` field and review remain outstanding.

Review round (2026-12-18): Dương Thị Bích Diệp's review of PR #39 asked for no blocking change. The requester had the follow-up about direct tests for the `captured_extra` and `received_late` outcomes of a remaining payment handled with tests only and no source change; the requester's prompts for this round are not reproduced here.

Related AI-log entry: A42-task21b. Test commit `4c64354` precedes the test fix `c6402ef` and the implementation commit `8cfeeda`; the review-round test commit is `4876ea4`.

### B42-task22 - R9 reminders (npm run reminders and GET /api/reminders)

Date: 2026-12-17 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

PA4 tracker task 22 covers rule R9: `npm run reminders` sends the reminders that are due at `APP_NOW`, sets `sent_at` so a rerun does not send again, skips cancelled bookings, and the customer sees the same reminders in `GET /api/reminders`.

Prompt 1 (tests only):

~~~text
Task 22 (R9 reminders). Write ONLY tests in server/test/r9-reminders.test.js. Do not touch server/src, docs/api, the seed or the schema, and do not run git commit.
Read docs/api/07-reminders.md, server/scripts/reminders.js, server/src/services/reminder.js, server/src/services/mail.js, server/test/mail.test.js and server/test/helpers first.
Every test name starts with "R9". Do not send real mail. Use a stub transport or a local capture, as mail.test.js does.
Cover these cases:
1. R9 running reminders sends the due reminder once. The mail names the booking code, the time and the place, and sent_at is set.
2. R9 running reminders twice sends once.
3. R9 a reminder that is not due yet, judged by APP_NOW and not by Date.now(), is not sent.
4. R9 cancelled booking gets none.
5. R9 GET /api/reminders shows the customer the same reminder. customer2 does not see Linh's reminder, and no token gets 401.
6. A mail failure leaves sent_at unset, so the reminder is retried and not lost.
Run the tests and show me that they fail for the right reason. No .skip, .only or todo.
~~~

Prompt 2 (implementation):

~~~text
The Task 22 tests in server/test/r9-reminders.test.js are committed. Implement R9. Make `npm run reminders` select due reminders by APP_NOW through config/clock.js, send mail through services/mail.js, and set sent_at atomically so a rerun or a concurrent run cannot double-send. Add GET /api/reminders with ownership checked inside the query, following docs/api/07-reminders.md. Do NOT edit server/test or docs/api. Run the same tests unchanged until they pass, then the full npm test. Do not run git commit.
~~~

Execution decisions: Work on `uyen/task-22-reminders`, created from `main`, because task 22 does not depend on the unmerged task 21b. Commit the tests before any source change. Keep the contract and seed unchanged. The test run uses a local SMTP server, so no real mail is sent. The agent does not commit.

Acceptance checks: The new tests fail only because the dispatcher and the route are missing, then pass unchanged, and the full suite passes. `git diff -- server/test docs` is empty for the implementation commit. A real send through Mailpit, a run on Node.js 22, the contract check of `07-reminders.md` and review remain outstanding.

Related AI-log entry: A43-task22. Test commit `99f413c` precedes implementation commit `a2c17a2`.

### B43-g8-staff-jobs - Verify and test G8 Staff Jobs (`GET /api/staff/jobs`, `PATCH /api/staff/jobs/:id`)

Date: 2026-12-17 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Task G8 verifies `GET /api/staff/jobs` and `PATCH /api/staff/jobs/:id` (`server/src/routes/jobs.js`, already merged on `origin/main` from S4 commits `d206364` and `7884737`), adds dedicated end-to-end integration and validation tests in `server/test/staff-jobs.test.js`, and runs fresh-seed contract and live UI walkthrough checks against `docs/api/08-jobs.md`, S4, and R6.

Prompt 1 (readiness and gap audit against `AGENTS.md` and `origin/main`):

~~~text
Read AGENTS.md, docs/api/README.md, and docs/api/08-jobs.md first, then inspect origin/main:
- server/src/routes/jobs.js and server/src/app.js
- server/src/routes/payments.js (confirmSlot job creation)
- server/src/services/booking-state.js (R6 interaction with staff_jobs)
- server/test/s4-ownership.test.js and client/src/pages/StaffJobsPage.jsx

Confirm what is already implemented for G8 (GET /api/staff/jobs, PATCH /api/staff/jobs/:id) and list any remaining gaps against docs/api/08-jobs.md, R6, S4, and the tracker requirement (`staff-jobs*.test.js`, contract check, and real UI walkthrough). Do not edit any files or run git commit yet.
~~~

Prompt 2 (end-to-end G8 test suite in `server/test/staff-jobs.test.js`):

~~~text
Inspect `git status` first (do not disturb any uncommitted local `AI-LOG.md` or `brief.md` changes, or stash/keep them separate), create a focused branch `diep/g8-staff-jobs` from `origin/main`, and write `server/test/staff-jobs.test.js` without modifying or weakening `server/test/s4-ownership.test.js`, `client/`, `docs/api/`, `server/db/schema.sql`, or `server/scripts/seed.js`:

1. End-to-end G8 flow via real API calls (no manual SQL `INSERT INTO staff_jobs`):
   - Propose & agree time -> `POST /api/bookings` -> `POST /api/payments/deposit` -> signed `POST /api/payments/vnpay/return` (STT 15 + STT 21).
   - Verify `GET /api/staff/jobs` returns the created `photographer` job for `tuan` and `makeup` job for `mai` with exact contract fields (`id`, `bookingId`, `role`, `service`, `customerName`, `date`, `time`, `location` = `'Khu trang điểm, tầng 1'` for makeup / room name or `'Tại chỗ'` for photographer, `status`, `previewsCount`), sorted chronologically.
2. Cross-feature integration & R6/R7 rules:
   - Upload a valid preview (`POST /api/staff/jobs/:id/previews`) and verify `previewsCount` increments in `GET /api/staff/jobs`.
   - Reschedule the booking via `PATCH /api/bookings/:id` (R7) and verify `GET /api/staff/jobs` reflects the updated date/time/location; cancel a booking and verify its jobs are excluded from `GET /api/staff/jobs` and return `409` on `PATCH /api/staff/jobs/:id`.
   - Verify `PATCH /api/staff/jobs/:id` updates `status` (`Chưa bắt đầu` -> `Đang làm` -> `Hoàn thành`) using `clock.js` (`updatedAt` ISO timestamp), does not mutate booking status, and unlocks R6 70% remaining payment flow when combined with photo selection.
3. Security & validation parity (S1/S4/One Error Shape):
   - `401` without token, `403` for non-staff and other staff (`staff3`, `mai` on `tuan`'s job and vice versa), `404` for unknown `:id` and NUL-byte `:id`, `400` with `error.fields` for invalid status, missing `status`, non-object body, malformed JSON, unknown fields, and `__proto__`.

Run `npm test` in `server/` and inspect `git diff -- server/test`. Report exact test counts and any discrepancy in `server/src/routes/jobs.js` before editing production code. Do not touch `AI-LOG.md`, `brief.md`, or `client/src/pages/StaffJobsPage.jsx`, and do not run `git commit`.
~~~

Prompt 2b (fix `staff-jobs.test.js` after starting PostgreSQL):

~~~text
PostgreSQL is now running; re-check `server/test/staff-jobs.test.js`, double `npm run seed`, and the full `npm test` suite. Fix the test payloads in `server/test/staff-jobs.test.js` to match `origin/main` (`participantCount: 10` for per-person `pkg-ky-yeu` in `POST /api/conversations`, and checking the R6 70% remaining-payment gate via `loadBookingTransitionState` and `assertBookingTransition` in `server/src/services/booking-state.js` since `POST /api/payments/remaining` is not mounted on `origin/main` yet), then commit the test fix.
~~~

Prompt 3 (fresh-seed contract check and live UI walkthrough on `/staff/jobs`):

~~~text
Continue on branch `diep/g8-staff-jobs` (HEAD `7d5c168`). Do not modify `server/src/routes/jobs.js`, `server/test/`, `client/`, `docs/api/`, `AI-LOG.md`, or `brief.md`, and do not run `git commit`.

1. Start the Express server in `server/` on port 3001 against the freshly seeded PostgreSQL 17 database (`npm run seed` twice, then `npm start`).
2. From the repo root, run:
   `node --dns-result-order=ipv4first tools/contract-check.mjs --base http://localhost:3001 --only 08-jobs.md`
   (and `--strict-values` if supported by the script) and record the exact pass/fail lines.
3. Verify G8 through the live UI on `/staff/jobs` (starting Vite dev or preview with `/api` proxied to `localhost:3001`):
   - Create a real booking from `c-linh-06` (STT 15) and complete a sandbox VNPay deposit (STT 21) so `job-GS-1024-photographer` (`tuan`) and `job-GS-1024-makeup` (`mai`) exist in PostgreSQL.
   - Sign in as `tuan` and `mai`, open `/staff/jobs`, update job status (`Chưa bắt đầu` -> `Đang làm` -> `Hoàn thành`), reload the page to confirm persistence in PostgreSQL, and verify zero console/network errors.
4. Report only directly observed outputs, counts, and any discrepancies (note any Task 28b client upload-picker mismatch separately without editing `client/`).
~~~

Execution decisions: I branched `diep/g8-staff-jobs` from `origin/main` (`1737391`, later rebased onto `f15fff0`) and kept `server/src/routes/jobs.js`, `server/test/s4-ownership.test.js`, `client/src/pages/StaffJobsPage.jsx` (deferring upload-picker alignment to Task 28b), `docs/api/`, `schema.sql`, and `seed.js` untouched. The assistant wrote `server/test/staff-jobs.test.js`, which I verified and recorded in `9cbd296` and `472a714`.

Acceptance checks: `npm run seed` succeeded twice consecutively; `npm test` passed `182/182` across `19` suites (`3/3` in `staff-jobs.test.js`, `0` skipped, `0` todo); `node --dns-result-order=ipv4first tools/contract-check.mjs --base http://localhost:3001 --only 08-jobs.md --strict-values` passed `5/5` (`0` FAIL); live browser walkthrough on `/staff/jobs` for `tuan` and `mai` after creating `GS-1024` (STT 15) and paying the sandbox deposit (STT 21) persisted `Chưa bắt đầu` -> `Đang làm` -> `Hoàn thành` across reloads with zero console or network errors.

Related AI-log entry: A44-g8-staff-jobs. Test commits `9cbd296` and `472a714` on `diep/g8-staff-jobs`.

### B44-g8-pr38-review-fix - Address PR #38 review findings on `diep/g8-staff-jobs`

Date: 2026-12-18 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini 4 Hydrogen (Medium).

Review follow-up: I worked with the assistant to review Kiên's PR #38 feedback (`6404301651` and `6404661601`) and address the confirmed test, rebase, and evidence gaps. The assistant added S1 SQL-injection probes, `__proto__` `error.fields` / prototype-pollution assertions, and JSON `null` / `text/plain` payload checks to `server/test/staff-jobs.test.js` (`19a4d30`). I rebased `diep/g8-staff-jobs` onto `origin/main` (`f15fff0`), preserved PR #39's `A42-task21b`/`B41-task21b`, and renumbered PR #38's entries to `A44`/`A45` (`AI-LOG.md`) and `B43`/`B44` (`brief.md`). Local `npm test` ran `182` tests (`38` passed, `144` failed with `ECONNREFUSED 127.0.0.1:5432` while PostgreSQL 17 was offline); Kiên's Round 2 verification on PostgreSQL `17.12` passed `182/182`, `5/5` on `08-jobs.md` (`--strict-values`), and `22/22` across `staff-jobs.test.js` + `r4-remaining.test.js` on `f15fff0`. Related AI-log entry: A45-g8-pr38-review-fix.

### B45-task28b-task33-plan - Plan Batch 2 integration and the backend security documentation handoff

Date: 2026-12-19 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

The PA4 team tracker identifies Task 28b as the G7–G9 client integration, covering VNPay checkout and result verification, reminders, staff jobs and preview upload, and customer gallery selection and receipt. Task 33 is the shared Rules and checks contribution to BACKEND.md. Kiên owns JWT and S1–S3. Task 29 is the subsequent production build and full G1–G11 walkthrough.

Prompt

~~~text
Review the project links, the updated course materials and API contracts, and the previous milestone artifacts in the parent workspace. Prepare a plan Codex can execute for the next ready assignment, PA4 Task 28b, with a detailed list of the actions I must perform myself. Check my other ready task in the team tracker and determine whether both can be completed in one session.
~~~

Planning decision. Run Task 28b and Kiên's portion of Task 33 in one execution session. Keep the client changes reviewable and give Uyên reproducible JWT and S1–S3 evidence for the BACKEND.md integration she owns under Task 32. Verify the real API on Node 22 and local PostgreSQL 17, with protected preview access, separate reminder errors, server-verified payment results, and persistence after a restart without reseeding. Keep reviewer approval, interactive sandbox steps and submission evidence explicit.

Follow-up. Include Task 29 in the same session after Task 28b passes its implementation checks. Generate `client/dist/` as a separate change and run the seven-account G1–G11 walkthrough in Vite preview against Express, with offline local checks and a real VNPay sandbox pass. Reopen the same data after restarting Express without a seed. If the reviewed source changes, rebuild the affected candidate and repeat the relevant production checks.

Related AI-log entry `A47-task28b-task33-plan`. Planning work only. No new source commit.

### B46-task28b-task33-task29 - Execute Batch 2 integration, document security checks and build the production client

Date: 2026-12-19 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt

~~~text
Execute PA4 Task 28b, my JWT and S1–S3 contribution to Task 33, and Task 29 in the same session. Carry out the automatable work, tell me what requires my participation and record the results using write-ai-evidence.
~~~

Execution decisions. Work from integrated upstream `16321ed` in a separate Kiên worktree after checkpointing the planning diff. Wire the client to the existing Express contracts. Prepare the four security rows for Uyên and build the production client separately from the source change. Verify the production build on Express and PostgreSQL, including all seven role landings and a restart without reseeding. The requester confirmed the team's VNPay merchant configuration is unavailable, so the real gateway transaction stays pending. Use isolated test-only credentials for local verification.

Related AI-log entries `A48-task28b`, `A49-task33-kien` and `A50-task29`.

### B47-task29-live-vnpay - Finish live payment and production acceptance

Date: 2026-12-19 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt

~~~text
Finish the live 30% deposit and 70% balance payment tests and verify the flow from the built client. After the checks pass, commit the work in separate parts, push the branch, and open a draft pull request for Diệp to review. Leave the pull request unmerged.
~~~

Checks. The production client completed both VNPay sandbox checkouts through the gateway's NCB method. Express returned HTTP 200 and recorded both payments as paid. Replaying the deposit return preserved a single reminder. The remaining payment locked photo selection. The gallery completed after receipt, and the booking remained fully paid and completed after restarting Express without reseeding. The G1–G11 production regression passed with all seven demo accounts and included reminder idempotency through a loopback mail catcher.

Commit evidence. Customer integration `82170a1`, staff upload `3a87c5a`, production bundle `b2d6a57`. See AI-log entry `A53-task29-live-payments`.

### B48-task28b-task29-task33-review - Align the draft review and tracker with the task requirements

Date: 2026-12-19 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt

~~~text
Make the existing draft pull request reflect the requirements and evidence for Tasks 28b and 29 and my JWT/S1–S3 contribution to Task 33. Update the team tracker to show the current review and handoff state. Record the work with write-ai-evidence and push the evidence in the same round.
~~~

Execution decisions. Keep the existing draft and Diệp's review request. For Task 28b, explain G7–G9 client requirements and evidence. For Task 29, show the production build, seven-account walkthrough, live sandbox payments, and restart persistence. For Task 33, include Kiên's four reproducible Rules and checks rows for Uyên's `BACKEND.md` integration. Track Tasks 28b and 29 as awaiting feedback and the shared Task 33 as in progress.

Related AI-log entry `A54-pa4-review-handoff`.

### B49-pr41-review - Address the checkout review and return PR #41 to Uyên

Date: 2026-12-20 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Astra.

Prompt

~~~text
Use Uyên as the sole reviewer on the ready-for-review PR. Address her feedback on the Task 28b customer checkout and the Task 29 production build. Update the branch, reply to her review, and ask her to check the changes.
~~~

Uyên requested a locked button during both checkout redirects, preservation of the VNPay return query across login, backend notes on the photographer-job prerequisite and the three sandbox payment choices, and a check of the evidence chronology. Her contract-check and suite-duration observations belong to tracker Tasks 30 and 36 respectively. See `A55-pr41-review` in `AI-LOG.md`.

### B50-task25-contract-check - Fresh-seed `docs/api/` contract verification and unmodified runner alignment

Date: 2026-12-20 (Asia/Saigon).
Requester: Dương Thị Bích Diệp (24120247).
Tool: Antigravity.
Model: Gemini Helium (Medium).

Prompt 1 (sync latest `main`, per-file fresh-seed `contract-check`, and validation probes):

~~~text
Sync to the latest origin/main and run every file in docs/api/ one by one against a local PostgreSQL 17 database (reached only through DATABASE_URL; no cloud DB, no committed DB file, no new dependencies or install scripts). Use APP_NOW via server/src/config/clock.js for scheduling time and integer VND for money.

Between each file: stop the server, re-run `npm run seed`, restart the server, and run `node tools/contract-check.mjs --base http://127.0.0.1:3001 --only <file.md>`. Also verify `npm run seed` works cleanly on both an empty and an already-seeded database.

Run validation probes against the real API for: missing required fields, wrong types, out-of-range/invalid formats, malformed JSON, and nonexistent IDs, checking the One Error Shape (400 with `fields`, 404 for missing IDs, no stack traces).

Do not edit schema.sql, seed.js, existing tests, or .env files. Do not commit or push automatically. Report per-file results, root causes of any failures, environment prerequisites (e.g. VNP_* sandbox variables), and any gaps relative to Node.js 22.
~~~

Prompt 2 (audit against official PA#4 rubric, unmodified `contract-check.mjs`, and R8 ruling):

~~~text
Compare our repository's tools/contract-check.mjs and docs/api/*.md against the official PA#4 rubric and the unmodified course contract-check.mjs (which supports only `{{token:...}}` placeholders).

Identify any local tool extensions or contract placeholders (such as `{{proposal:...}}`) that the grader's script does not support, and confirm which files rely on state not present in the fresh seed (each must create its state via initial requests and note it under `## Changes`).

Verify our payment flow against the lecturer's R8 ruling and S1–S5 rules: signed return URL verification, amount check against the server-computed booking price, idempotent replay returning 200 or 409 without 500 or side effects, failed/cancelled payments changing nothing, `VNP_RETURN_URL=http://localhost:4173/thanh-toan/ket-qua` in server/.env.example (placeholders only), and marking.env kept outside git and the submission ZIP.
~~~

Prompt 3 (align contracts, server proposal IDs, and restore original course `contract-check.mjs`):

~~~text
On a new `diep/...` branch, follow AGENTS.md and the PA#4 rubric strictly:
1. Update docs/api/ contracts (03-chat.md, 05-bookings.md, 06-payments.md, 09-gallery.md) and their `## Changes` sections first to use deterministic sequential proposal IDs (`prop-01`, `prop-02`, ...), removing all `{{proposal:...}}` placeholders.
2. Update `nextProposalId` in server/src/routes/conversations.js to generate deterministic sequential IDs (`prop-01`, `prop-02`, ...) using parameterized SQL (S1) and a PostgreSQL advisory transaction lock, preserving all ownership checks (S4). Do not modify schema.sql, seed.js, or package.json; do not add dependencies or install scripts.
3. Never edit, skip, or weaken existing tests to make them pass (check `git diff -- server/test`). No `.skip`, `.only`, or `todo` tests allowed.
4. Restore tools/contract-check.mjs to the unmodified course version (`1d873cb^`) without rewriting git history.
5. Verify done with: the unmodified contract-check.mjs run per file on fresh seeds (stop, seed, restart between files), and `npm test` offline in server/ against DATABASE_URL (also note Node.js 22 / `npm ci --ignore-scripts` if not run on Node 22).
6. Never commit secrets, .env, or marking.env. Do not run git commit, push, or merge automatically; leave all changes unstaged for my review and cross-review (Kiên -> Diệp -> Uyên -> Kiên), and give me the exact commit order: `docs(api): ...` first, then `fix(chat): ...`, then `chore(tools): ...`, followed by a separate same-day `log: ...` entry in AI-LOG.md recording tool, model, actual checks, mistakes caught, and commit evidence.
~~~

Acceptance checks: With `gradstudio-pg17` (PostgreSQL 17) running on Node.js `v24.21.0`, every file in `docs/api/` passed standalone on a fresh seed with the unmodified course `contract-check.mjs` (`121/121` PASS, `0` FAIL across all 10 files, passing sandbox `VNP_*` values in process env for `06-payments.md`), validation probes passed `62/63` (the remaining case was `POST /api/conversations/c-linh-06/propose-time` returning `409 Conflict` after a booking had already been created on `c-linh-06`), and `npm test` in `server/` passed `207/207` across `22` suites (`0` failed, `0` skipped, `0` todo). A Node.js 22 / `npm ci --ignore-scripts` run remains pending. Merged `origin/main` (`b1e0e42`, PR #41) cleanly via `18e5748` — PR #41 touched only `client/`, `BACKEND.md`, `brief.md`, and `AI-LOG.md`, so no re-run of backend contract checks was required.

Related AI-log entry: A56-task25-contract-check. Commits `57c0522`, `b97b772`, `d3d967f`, and merge `18e5748` on `diep/contract-check-docs-api`.

### B51-task31-tdd-audit - Read-only audit of test-first development and test integrity for R1-R9 and S1-S5

Date: 2026-12-20 (Asia/Saigon).
Requester: Nguyễn Thanh Hạ Uyên (24120243).
Tool: Claude Code.
Model: Claude Sonnet 5.5.

Prompt 1 (cross-check test-first development and unweakened tests):

~~~text
Task 31: cross-check that the PA#4 rules were developed test-first and that no test was weakened. This is a READ-ONLY audit. Do not edit any tracked file, do not run git commit, and do not change the working tree. Use `git worktree add` under the scratchpad directory for every checkout, and remove the worktrees at the end.
Read AGENTS.md and server/package.json first. Use the test DATABASE_URL from server/.env (do not print its value).

Scope: R1, R2, R3, R4, R5, R6, R7, R8, R9, S1, S2, S3, S4, S5.

(a) Red phase. For each rule in scope, find the commit that first added its test file (`git log --diff-filter=A --format='%h %an %s' -- server/test/<file>`), and run `git show --stat` on it to see whether it also touched server/src.
   - If it is a test-only commit, check out its worktree and run only that rule's test file. Report the exact failing test names and the first failure message. A pass here is a finding.
   - If the commit also contains server/src changes, report it as "test and code in the same commit" and do not run it.
   - Run the red check for at least 4 rules. Use `npm ci --ignore-scripts` inside the worktree's server/ directory once and reuse it.

(b) Unchanged test is still green. For each test file in scope, take the version from its first commit, copy it into a clean worktree of the current main under a temporary name, and run it against the final code. List every test name that fails and say why (a later documented contract change, or a weakened or changed assertion). Compare each file's later history with `git log -p --follow -- <file>` and list every commit that removed or changed an assertion, with its commit message, and whether a `## Changes` entry in docs/api/ or an AI-LOG.md entry explains it.

(c) Run `grep -rnE '\.skip|\.only|todo' server/test` and report the result. It must be empty.

Also report any test that passes only because the endpoint returns 404 (a failure-path test with no paired successful request).

Output a table with the columns: rule, test file, first commit, test-only or mixed, red result, green-with-final-code result, notes. Then list every problem found, separately from passes. Do not fix anything.
~~~

Acceptance checks: Node.js `v22.24.0` with PostgreSQL 17 (`dukstudio-pg`), `main` at `12c0288`. Of 24 test-only first commits, 17 files failed as intended in the red phase and 7 passed at once (no red phase); these seven are additional, security-verification or relocated tests written after the code they check already existed (details per file in A57), and the rule behind each still has a test-first file. `c8104e9` and `0d63487` are mixed commits (test and code in one commit) and were not run. The first-commit version of 23 of 24 files passes against the final code, and the only failure (`r4-remaining`) is a SQL error inside the test, fixed by `c6402ef` and recorded in `A42-task21b`. No assertion was removed or weakened, `grep -rnE '\.skip|\.only|todo' server/test` is empty, and no test passes only on a 404. The full `npm test` passed 207/207 in 268.5 seconds. Offline operation was not verified. The audit itself fixed nothing.

Related AI-log entry: A57-task31-tdd-audit. Commits on `uyen/task31-tdd-audit` (PR #43): `625caa3` for this entry and `80ce8fa` for the AI-log entry, followed by a later commit that applies Diệp's review changes.

### B52-task33-template - Complete Kiên's backend evidence in Uyên's template

Date: 2026-12-20 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Codex.
Model: GPT-6.2 Sol.

Prompt

~~~text
Use the BACKEND.md template on uyen/task33-backend-rows. Fill in my Task 33 JWT and S1–S3 checks and commit the update on that branch.
~~~

The template also assigns Kiên the sign-in storage paragraph. See AI-log entry `A58-task33-template` and documentation commit `c2cf8fe`.

### B53-task34-ai-log-sync - Audit PA#4 chats and synchronize AI-LOG.md for STT 34

Date: 2026-12-21 (Asia/Saigon).
Requester: Nguyễn Đình Trung Kiên (24120195).
Tool: Antigravity.
Model: Gemini Helium (Medium / High).

PA4 tracker STT 34 covers synchronizing `AI-LOG.md` under `## PA#4` with team conventions and the `write-ai-evidence` skill, preparing for Uyên's STT 35 consolidation check.

Prompt:

~~~text
Audit all local Antigravity and Codex chats for WEB-DUKStudio against origin/main's AI-LOG.md and the write-ai-evidence skill. Read every user message and assistant answer in order before editing; stop and report if any chat is unreadable. Create a new branch from origin/main, log only substantive task work (exclude pure reviews of teammates' PRs), preserve already-recorded model values (fallback GPT-6.2 Sol for Codex, Gemini Hydrogen before Helium and Gemini Helium thereafter for Antigravity), and insert missing entries in chronological order written contemporaneously. Incorporate the independent Codex audit and PR #34 check, verify all STT 34/35 requirements, then commit separately, push, open a PR for Hạ Uyên to review, and update STT 34 in the PA#4 tracker. Include this session in brief.md and AI-LOG.md.
~~~

Execution decisions: Keep `GPT-6.2 Sol` on `A41-task28a-review` and `A1–A3`/`A9–A12`; do not add `PR #20` (`7497254`); keep `f193f08` (PR #23 `PORT` validation) omitted; fix `A9`, `A13-task5`, `A29-schedule`, `A42-task21b`, `A45-g8-pr38-review-fix`, and `A56-task25-contract-check`. PR #34 was confirmed 100% pure cross-review of Diệp's work, so no entry was added for it. Leave `SELF_ASSESSMENT_REPORT.md` untouched and keep prior unstaged drafts from `kien/pa4-task-28a-client-api` in `stash@{0}`.

Related AI-log entry: A59-task34-ai-log-sync. Commits on `kien/pa4-ai-log-sync` (PR #46): `292c1ff` (`brief.md`), `379bf9d` (`AI-LOG.md`), followed by the separate `brief.md` and `AI-LOG.md` commits recording this session.

## PA#5

### B13-pa5-task1 - Verify Kiên's share of PA5 Task 1 and post the Vietnamese tracker handoff

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-26 (retrospective for 2026-12-21, ICT)
Tool: Codex
Model: GPT-6.2 Sol

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 1 | PA5 team tracker | Shared preparation: Git identity, PA#2–PA#4 `AI-LOG.md` preservation, `pa4` tag and secret scan (Diệp), and agreement on the three gates and Self-review incidents |

#### Prompt

Read the project links, course materials, earlier milestone archives, and PA#5 team tracker. Plan and execute my share of PA5 Task 1 using the schedule in the tracker (ignoring conflicting older PDF deadlines). Verify my Git identity, compare the submitted PA#2 and PA#3 logs with `main`, verify candidate Self-review fix commits, keep any prepared PA#5 work and evidence on separate local branches without pushing or merging, and report what remains for teammates. Draft a confirmation message for Uyên and Diệp, then replace everything added to Task 1 cell `H3` and its tooltip on the tracker with concise Vietnamese reporting my completed results and the items each teammate still needs to confirm.

#### Execution decisions

- Followed the PA#5 team tracker schedule rather than the earlier dates in the downloaded PA#5/PA#6 PDFs.
- Kept the PA#4 baseline and pending PA#4 report untouched; created separate local preparation branches from `5f54ed4` (after PR #46 merged) without pushing or merging.
- Replaced the initial English Task 1 cell text with Vietnamese in both `PA#5!H3` and its tooltip, leaving the shared Task 1 status at `Đang làm` on `2026-12-21` while teammates confirmed their items.
- Kept this entry as a retrospective integration of the `2026-12-21` local draft (`B1` on unmerged branch `kien/pa5-ai-evidence`, `25641a9`) plus the previously unrecorded tracker-handoff step.

#### Checking instructions

Confirm the effective Git identity matches recent `main` commits; confirm the PA#2 and PA#3 submission archive logs match `main` after normalizing BOM, line endings, and boundary whitespace; confirm fix commits `4b619fe`, `697f42d`, and `ec332ec` resolve in Git; and confirm `PA#5!H3` and its tooltip record the concise Vietnamese results and pending teammate confirmations.

Related AI-log entry: `A13-pa5-task1`. Commit evidence: local draft `25641a9` (`kien/pa5-ai-evidence`, not on `main`); no source commit on `main`.

### B14-pa5-task2 - Prepare PA5 Task 2 AGENTS.md rules and open PR #48

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-26 (retrospective for 2026-12-21, ICT)
Tool: Codex
Model: GPT-6.2 Sol

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 2 | PA5 team tracker | Update `AGENTS.md` for PA#5 (2-minute readable rules, stack, gate commands, anti-weakening never list), one nonblank line per commit |
| PA5 Task 1 | PA5 team tracker | Shared prerequisite where the team confirms exact gate commands and dependencies |

#### Prompt

Prepare the independent PA5 Task 2 `AGENTS.md` updates in parallel on the local PA#5 work branch while waiting for team confirmation of exact gate commands and tooling dependencies. Follow the one-line-per-commit rule for `AGENTS.md`, tie markup and session rules to verified PA#2/PA#3 incidents, keep the paired evidence on a separate local branch, and leave merging unauthorized. Later in the same session, push the branch and open a ready-for-review pull request targeting a separate PA#5 integration branch (before PA#4 is finalized) with a detailed description, request Uyên (`nguyenthanhhauyen`) to review, and update Task 2 on the tracker with a concise Vietnamese note.

#### Execution decisions

- Deferred exact gate command strings until team agreement in Task 1.
- Initially authorized local commits only; later explicitly authorized pushing `kien/pa5-task1-2-4` and opening [PR #48](https://github.com/tkien-ngdinh/DUKStudio/pull/48) against `kien/pa5-integration` with Uyên requested as reviewer.
- Kept this entry as a retrospective integration of the `2026-12-21` local draft (`B2` on `kien/pa5-ai-evidence`, `6b23e39`) plus the previously unrecorded PR #48 publication.

#### Checking instructions

Confirm each of the eight `AGENTS.md` commits touches only `AGENTS.md` and adds or replaces exactly one nonblank line; confirm the markup and session rules trace to `4b619fe` and `697f42d`; confirm PR #48 targeted `kien/pa5-integration` with `nguyenthanhhauyen` requested; and trace the cherry-picked commits on `main` (`719c3c3..d5ff7f2`).

Related AI-log entry: `A14-pa5-task2`. Commit evidence: original PR #48 commits `1587ebe..9e35b6d` on `kien/pa5-task1-2-4` (PR #48 closed unmerged on `2026-12-24`); cherry-picked onto `main` in PR #50 as `719c3c3..d5ff7f2`.

### B15-pa5-task4 - Prepare PA5 Task 4 ESLint flat configuration and open PR #48

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-26 (retrospective for 2026-12-21, ICT)
Tool: Codex
Model: GPT-6.2 Sol

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 4 | PA5 team tracker | Create ESLint flat config (`eslint.config.mjs`) and `lint` script for `client/` and `server/`, with red-to-green evidence and no `eslint-disable` |

#### Prompt

Prepare the PA5 Task 4 ESLint flat configuration in parallel with Task 2 on the local PA#5 work branch while waiting for team approval of dev dependencies and shared root manifest ownership. Keep package manifests and lockfiles untouched, check configuration syntax and intended file scope statically, keep paired evidence on a separate local branch, then publish the work in PR #48 targeting `kien/pa5-integration` for Uyên to review and update Task 4 on the tracker in concise Vietnamese.

#### Execution decisions

- Kept `package.json` and `package-lock.json` unmodified pending explicit team approval of ESLint dev dependencies and coordination with Uyên's formatter task.
- Combined Tasks 2 and 4 into [PR #48](https://github.com/tkien-ngdinh/DUKStudio/pull/48) targeting `kien/pa5-integration` with `nguyenthanhhauyen` requested; left installation, the `lint` script, and red-to-green execution pending until approval.
- Kept this entry as a retrospective integration of the `2026-12-21` local draft (`B3` on `kien/pa5-ai-evidence`, `6b23e39`) plus the previously unrecorded PR #48 publication.

#### Checking instructions

Run `node --check eslint.config.mjs` and verify the static scope matches the tracked client, Vite config, and server files with generated/private folders excluded; confirm no packages or `server/test` files changed on `kien/pa5-task1-2-4`; and trace the landed ESLint config on `main` (`2b0e7ee` in PR #50).

Related AI-log entry: `A15-pa5-task4`. Commit evidence: draft commit `8efd7b8` on `kien/pa5-task1-2-4` (PR #48 closed unmerged on `2026-12-24`); final ESLint gate landed on `main` in PR #50 (`2b0e7ee`, `46424e7`, `d390aa1`).

### B4 - Review the PA5 harness changes in PR #50

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-24 (ICT)
Tool: Codex
Model: 6.2 Astra

#### Prompt

Review Diệp’s PR #50 from the perspective of my assigned PA5 work. Check Task 1 (shared preparation), Task 2 (assistant rules), Task 4 (lint) and Task 6 (CI) against the tracker. Identify what is complete, what still needs evidence and what should change. Verify the results against the PR head and publish a technical review comment.

#### Review record

Reviewed `fbfcb396` against `374f01c`. Use the submitted archive, rule history, local gate runs and GitHub Actions step results to distinguish the author’s claims from independently verified outcomes. The matching PA5 AI-log entry is A4. [Published review](https://github.com/tkien-ngdinh/DUKStudio/pull/50#issuecomment-8019798017)

### B5 - Review the test gate and Diệp’s PA5 deliverables in PR #50

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-24 (ICT)
Tool: Codex
Model: 6.2 Astra

#### Prompt

Extend the review in B4 to Diệp’s own PA5 tracker assignments in PR #50. Review the test gate (5), her share of preparation and AI evidence (1 and 11), and readiness for the harness timeline and incident review (9) and final checks (13). Review her contributions to Uyên’s formatter and pre-commit hook (3 and 7). For both rounds, identify what works, what needs fixing, what the team must agree on and which evidence is still due. Post the findings on the PR and commit the paired review records to its branch.

#### Review record

Reviewed `ccb78e7`. A4 covers the earlier review of Kiên’s assignments. A5 records the clean-database test, historical R9 replay, hook controls and follow-up owners. [Follow-up review](https://github.com/tkien-ngdinh/DUKStudio/pull/50#issuecomment-8020095043)

### B17-pr50-review - Review PA5 tasks 1-7 in PR #50

Contributor: Nguyễn Thanh Hạ Uyên (24120243)
Date: 2026-12-26 (retrospective for 2026-12-24, ICT)
Tool: Claude Code
Model: Claude Sonnet 5.6

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Tasks 1-7 | PA5 team tracker | Preparation, `AGENTS.md`, Prettier, ESLint, tests, CI and pre-commit hook, as delivered in PR #50 |

#### Prompt

```text
https://github.com/tkien-ngdinh/DUKStudio/pull/50

You are reviewing PA#5 (CSC13008), repository DUKStudio. Review the changes for
tasks 1–7. REVIEW AND REPORT ONLY: do not edit files, commit or push.
Read AGENTS.md and the PA#5 rubric first. If you cannot verify something, write
"NOT VERIFIED" instead of guessing.

GENERAL RULES (any violation = BLOCKER)
- No weakened gates: no .skip/.only/todo, no deleted tests, no loosened assertions,
  no eslint-disable, no disabled rules, no CI step that cannot fail
  (continue-on-error, || true). Any exception must be justified in the commit
  message or HARNESS.md.
- No secrets or .env files in the code or anywhere in git history.
- Do not modify the PA#2–PA#4 entries in AI-LOG.md. Do not rewrite history.
- Each change to the rules file, a gate or AI-LOG.md is its own commit, with a
  message saying what changed and why. PRs must not be squash-merged.
- Each gate must have a commit SHA or CI run where it failed, followed by the
  commit that made it pass.

PER TASK
1. Preparation: commit author name/email match who did the work; tag pa4 points to
   the submitted commit; a secret scan has been done.
2. AGENTS.md: readable in 2 minutes; stack and commands match the repo; the never
   list is specific to this product; one commit per added or changed line.
3. Prettier: format:check only checks (--check, not --write); the config commit is
   separate from any reformatting commit; .prettierignore includes AI-LOG.md,
   client/dist and lockfiles; line endings are consistently LF (.gitattributes) so
   the check does not fail on Windows.
4. ESLint: flat config covers both client/ and server/; ignore patterns do not
   exclude real source code; the lint script does not use --fix.
5. Tests: npm test runs offline on a clean database; no .skip/.only/todo; the
   test-first red -> green SHAs actually exist and behave as claimed.
6. CI: runs on every push; uses PostgreSQL 17 and npm ci --ignore-scripts; runs
   exactly the same format:check, lint and test commands as AGENTS.md and local;
   no real secrets in CI env; at least one red run followed by a green one.
7. Pre-commit hook: blocks .env and marking.env (but allows .env.example); checks
   staged files only; does not auto-fix files; setup is documented
   (git config core.hooksPath .githooks); the hook file uses LF and is executable;
   no install scripts added.

VERIFICATION
On a fresh clone, run the documented commands and paste their output. Run
git log --follow -p on each gate file to look for any weakening.

OUTPUT FORMAT
A table: Task | Severity (BLOCKER / SHOULD FIX / SUGGESTION) | File:line or SHA |
Problem | Fix. End with a verdict for each task: PASS / FAIL.

Explain in Vietnamese
```

#### Execution decisions

- Reviewed head `b102d81` against `374f01c` without editing, committing or pushing repository files.
- Read the official PA5 rubric from Google Drive because no copy was in the repository.
- Ran the checks in disposable clones, with a portable PostgreSQL 17.6 outside the repository.

#### Checking instructions

At `b102d81`, run both locked installs, `npm run format:check`, `npm run lint` and `npm test` on a fresh clone with the `ci.yml` environment. Replay `d5ff7f2` -> `d390aa1`, `d234aae` -> `15d35c6` and `99f413c` -> `a2c17a2`, and exercise `.githooks/pre-commit` in a throwaway clone.

Related AI-log entry: `A17-pr50-review`.

### B9 - Address PR #50 review items for PA5 Tasks 1–7

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-24 (ICT)
Tool: Antigravity
Model: Gemini Helium (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 1 | PA5 team tracker | Shared preparation: Git identity, PA2–PA4 log check, `pa4` tag provenance, secret scan, and gate/incident decisions |
| PA5 Task 2 | PA5 team tracker | `AGENTS.md`: concise 2-minute rules file with exact gate commands, one nonblank line per commit, and incident-linked rules |
| PA5 Task 4 | PA5 team tracker | ESLint gate (`eslint.config.mjs`, `npm run lint`, and red-to-green verification) |
| PA5 Task 6 | PA5 team tracker | CI workflow (`.github/workflows/ci.yml`) aligned with the exact documented commands |

#### Prompt

Review all CI runs and teammate review comments on PR #50 (branch `pa5/gates-ci-setup`) through Diệp’s final response at `cdec07a`. Verify which items assigned to Kiên are valid against the PA5 rubric and current repository state, and fix only the valid items inside PA5 Tasks 1–7 (leave Tasks 8+ and teammates’ files untouched). Record the paired execution evidence in `brief.md` and `AI-LOG.md` under `## PA#5`, commit with English commit bodies explaining why (keeping one nonblank line per commit for `AGENTS.md`), push to PR #50, and post a detailed reply explaining every change, confirmation, and deferred item.

#### Execution decisions

- Kept edits strictly within Kiên’s Tasks 1–7 scope: updated `AGENTS.md` (Tasks 2 and 6 command alignment), verified the four proposed Self-review incident commits before confirming them, and recorded team decisions in the PR #50 reply.
- Left Task 8 (`HARNESS.md`, including `git config core.hooksPath .githooks`, subject-only commit rationale, and hook block-to-pass transcript) out of scope as requested.
- Left `eslint.config.mjs` expansion to `mock/` and `tools/` out of scope (Task 4 already passed review and was not requested in the final comment) and left GitHub repository merge settings (`allow_squash_merge`, `allow_rebase_merge`) as an explicit manual admin action for Kiên rather than mutating repo settings automatically.
- Preserved the existing `pa4` tag (`374f01c`), all PA#2–PA#4 `AI-LOG.md` entries, and earlier PR #50 history.

#### Checking instructions

Verify `AGENTS.md` word count fits a 2-minute read, confirm exact parity of install and gate commands with `package.json` and `.github/workflows/ci.yml`, verify both incident-linked rules (`c135b92`, `e90ac2b`) remain verbatim, verify each `AGENTS.md` addition commit adds exactly one nonblank line with `0` deletions and passes `git diff --cached --check`, verify `git diff -- server/test` is empty, and verify all confirmed incident SHAs resolve cleanly in Git.

Related AI-log entry: `A9`. Commit evidence: `e01fba3`..`2b03ab5` (`AGENTS.md`), followed by the separate commits for `brief.md` (`B9`) and `AI-LOG.md` (`A9`).

### B10 - Initialize and finalize HARNESS.md sections 1, 2, 3, and 7 (PA5 Task 8)

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-24 to 2026-12-25 (ICT)
Tool: Antigravity
Model: Gemini Helium (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 8 | PA5 team tracker | Initialize `HARNESS.md` sections 1 (Team), 2 (The gates with red-to-green evidence), 3 (How to run them and Actions link), and 7 (What we would change) |
| PA5 Task 9 | PA5 team tracker | Downstream teammate task (Diệp): `HARNESS.md` sections 4 (Rules file timeline) and 5 (Self-review) |
| PA5 Task 10 | PA5 team tracker | Downstream teammate task (Uyên): `HARNESS.md` section 6 (Human gates) and `server/.env.example` check |

#### Prompt

Read the project repository state, course rubrics, and PA#5 team tracker to complete PA5 Task 8 (`HARNESS.md` sections 1, 2, 3, and 7) on a clean branch from `origin/main` (`d8c647c`), leaving sections 4, 5, and 6 pending for their assigned owners. Do not modify `AGENTS.md` (the optional five-line restoration noted under Task 9 was excluded), `server/.env.example`, source code, or tests. Verify all cited evidence end to end three times before pushing, open a detailed pull request requesting Uyên (`nguyenthanhhauyen`) to review, update the PA#5 tracking sheet, verify and address every valid finding from Uyên’s two review rounds on PR #51 (including capturing a real blocked `git commit` and retry SHA for the pre-commit hook), push the fixes, and reply on PR #51 requesting final check before merge.

#### Execution decisions

- Worked strictly in a fresh branch `kien/pa5-task8-harness` created from `origin/main` (`d8c647c`) to keep an unrelated checkout untouched, with `core.hooksPath=.githooks` enabled locally for the review-fix commits.
- Scoped `HARNESS.md` strictly to Task 8 (sections 1, 2, 3, and 7); left sections 4, 5, and 6 pending for Diệp (Task 9) and Uyên (Task 10), and left `server/.env.example` defaults to Task 10.
- Explicitly requested `nguyenthanhhauyen` (Uyên) as the PR reviewer per Kiên’s instruction rather than the default `Kiên -> Diệp` rotation; left merging unauthorized so Uyên merges with **Create a merge commit** after final check.
- Preserved all PA#2–PA#4 entries, all earlier PA#5 entries (`A4`–`A9`, `B4`–`B9`), and earlier PR #51 commits without rewriting history. The initial `B10` (`1b44aab`) and `A10` (`19a5ae5`) commits remain in git history on this unmerged branch; this forward update keeps one complete Task 8 record across the creation commit and both PR #51 review rounds.

#### Checking instructions

Confirm every commit SHA, test count, CI run ID, and file reference in `HARNESS.md` resolves directly in Git or GitHub Actions; confirm section 1 lists completed work only (including PA#2 pages and separating Uyên’s Task 3/7 ownership from Diệp’s PR #50 implementation); confirm section 2 states the true `ci.yml` trigger (push on all branches, PRs into `main`), cites `46424e7` for `format:check`/`lint` scripts, reconciles the `102`-file Prettier failure against `fbfcb39` while marking `104` in `A7` unrecorded, omits unverified offline/masking claims, and records the real blocked `git commit` output on dummy `marking.env` plus passing retry SHA `9b79ebb`; confirm section 3 matches `AGENTS.md`, `package.json`, `BACKEND.md`, and `ci.yml` verbatim (including `git config core.hooksPath .githooks`, both `--ignore-scripts` installs, `createdb -U postgres gradstudio_test`, `DATABASE_URL` example, and all `server/.env.example` variable names without real secrets); confirm section 7 names a single first gate (formatter check in CI) and states it catches format errors early; confirm `marking.env` is absent from disk and history; confirm LF endings and zero UTF-8 replacement characters; and confirm `git diff origin/main...HEAD` touches only `HARNESS.md`, `brief.md`, and `AI-LOG.md`.

Related AI-log entry: `A10`. Commit evidence: `caefe49` (initial `HARNESS.md`), `9b79ebb` (PR #51 round 1 fixes and retry pass), `b6f590f` (hook block output and retry SHA), `2b2bc14` (PR #51 round 2 wording fixes), and the separate forward commits updating `brief.md` (`B10`) and `AI-LOG.md` (`A10`).

### B12 - Write HARNESS.md section 6 and check server/.env.example (PA5 Task 10)

Contributor: Nguyễn Thanh Hạ Uyên (24120243)
Date: 2026-12-25 (ICT)
Tool: Claude Code in VS Code
Model: Claude Sonnet 5.6

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 10 | PA5 team tracker | `HARNESS.md` section 6 (Human gates) and the `server/.env.example` check |

#### Prompt

You are helping me with task 10 of PA#5 (CSC13008), repository DUKStudio: write section 6 "Human gates" of HARNESS.md and check .env.example. Work from the latest main on a new branch. Read the PA#5 rubric (criterion 5), AGENTS.md, HARNESS.md and AI-LOG.md first. Do not commit or push: I will.

RULES
- Use only facts you can verify in the repo, git history or repo settings. Never invent who did something. If you need a fact from me, ask first.
- If you cannot verify a claim, write "NOT VERIFIED" and tell me.
- Do not edit sections 1-5 or 7, or any existing AI-LOG.md entry.

SECTION 6 - Human gates
- A table: step | why it cannot be undone with one command | who ran it | where that is recorded (commit, never-list line, hook, CI or repo setting).
- Consider: database reset/seed/migration, pushing or merging to main, sending reminder mail to a real address, payments outside the VNPay sandbox. Say so if a step never happened; do not imply that it did.
- At least one piece of work the team chose NOT to delegate to AI, and why, matching a "Tool: none" or "Rejected" entry in AI-LOG.md. Show me the candidates and let me choose. If there is none, tell me.
- Describe the existing safeguards after verifying them: only merge commits are allowed (allow_squash_merge=false, allow_rebase_merge=false); the .githooks/pre-commit hook blocks .env, *.env, marking.env, *.pem, *.key and exits 1 when a local tool is missing. State their limits honestly (for example git commit --no-verify skips the hook).
- Note that tag pa4 (374f01c) differs from .git/HEAD in the PA4 ZIP (a32a6da), while BACKEND.md matches 374f01c. Keep the tag unchanged.

SECRETS AND .env.example
- Scan the whole git history for secrets and .env files. Report the commands and results without printing any secret value.
- The rubric says .env.example lists variables without values. Report every variable that has a value, and whether tests or the setup steps depend on it. Do not change the file until I agree.

OUTPUT
The section 6 draft in English, the check results, and a list of questions for me. Keep it specific to this project, with no generic statements.

#### Execution decisions

- Worked on `uyen/pa5-human-gates`, created from `main` (`d0196aa`); no commit or push by the assistant.
- Uyên chose the non-delegated work: writing other members' `AI-LOG.md` entries (PA#3 Entry 46).
- Uyên agreed to comment out the six example values in `server/.env.example`.
- Updated `BACKEND.md` section 2 so the setup steps still work; left `HARNESS.md` sections 1-5 and 7 unchanged.

#### Checking instructions

Check each row of section 6 against the cited commit, `AI-LOG.md` entry or repository setting. Copy `server/.env.example` to `server/.env`, set `DATABASE_URL` and `JWT_SECRET`, uncomment `APP_NOW`, and run `npm test` against a disposable database.

Related AI-log entry: `A12`.

### B18-harness-post-pr53 - Update HARNESS.md pending line, APP_NOW setup, and PR #52-#56 status

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-26 (ICT)
Tool: Antigravity
Model: Gemini Helium (XHigh)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 8 | PA5 team tracker | Initialize `HARNESS.md` sections 1 (Team), 2 (The gates), 3 (How to run them), and 7 (What we would change), merged in PR #51 (`9424014`) |
| PA5 Task 9 | PA5 team tracker | `HARNESS.md` sections 4 (Rules file timeline) and 5 (Self-review) by Diệp, merged in PR #52 (`d0196aa`) |
| PA5 Task 10 | PA5 team tracker | `HARNESS.md` section 6 (Human gates) and `server/.env.example` check by Uyên, merged in PR #53 (`803d371`) |
| PA5 Task 11 | PA5 team tracker | Kiên's retrospective PA#5 Task 1/2/4 log entries and PR #50/#51 closeout in `AI-LOG.md` and `brief.md`, merged in PR #54 (`f89de88`) |
| PA5 Task 12 | PA5 team tracker | PA#5 `AI-LOG.md` / `brief.md` audit and chronological ordering by Uyên; PR #56 (`c649d49`) merged the reorder, with the Task 12 audit note still requested in Diệp's PR #56 review |
| PA5 Task 13 | PA5 team tracker | Diệp's final verification work: rebuilding `client/dist/`, capturing `checks/ci-runs.png`, and running a fresh clone to save `checks/gates-final.txt` |

#### Prompt

Verify whether the teammate follow-up after PR #56 merged is accurate, and if so carry it out and report back when finished. From the latest `main` (`c649d49`), open a separate `kien/...` pull request to patch the two `HARNESS.md` gaps noted during PR #53:

- Remove the line 5 statement that sections 4, 5, and 6 remain pending for their assigned owners.
- Update section 3 (Fresh-copy setup) to instruct uncommenting `APP_NOW` in `server/.env`, because PR #53 commented out `APP_NOW` in `server/.env.example` and leaving it commented causes 2/207 tests (`R5` and `R6`) to fail.
- Optionally refresh the section 1 Team table (adding Diệp's Task 9 and Uyên's Task 10/12 work) and update section 4 minor item #5 to show Task 10 is finished.

Merge the pull request into `main` with a merge commit so Diệp can pull `main` and run the fresh-clone check for `checks/gates-final.txt` on Task 13.

#### Execution decisions

- Verified PR #56 merge state (`c649d49`), PR #53 body/reviews/diff (`5fe4e33`, `803d371`), `server/.env.example`, `server/src/config/clock.js`, `server/test/r5-gallery-select.test.js:497`, `server/test/r6-booking-state.test.js:261`, and `BACKEND.md` section 2 before editing.
- Created a separate branch `kien/pa5-harness-post-pr53` from `origin/main` (`c649d49`), leaving an unrelated local checkout untouched.
- Applied the optional section 1 Team table and section 4 minor item #5 updates strictly from merged PR evidence: Kiên (Task 8 PR #51, Task 11 PR #54), Uyên (Task 10 PR #53, PR #55, PR #56; noted that PR #56's review still requested the Task 12 audit note rather than marking Task 12 finished), and Diệp (Task 9 PR #52).
- Explicit authorization in the request covered committing, pushing `kien/pa5-harness-post-pr53`, opening a pull request into `main`, and merging with a merge commit after CI passes.
- Kept `AGENTS.md`, `BACKEND.md`, `server/.env.example`, and all source/test files unchanged.

#### Checking instructions

Verify every cited commit SHA (`9424014`, `d0196aa`, `803d371`, `5fe4e33`, `f89de88`, `ec0e2af`, `c649d49`) resolves in Git; verify `HARNESS.md` line 5 and section 3 match `server/.env.example`, `clock.js`, `r5-gallery-select.test.js:497`, `r6-booking-state.test.js:261`, and `BACKEND.md` section 2; verify `git diff --cached --check` passes and `server/test/` is untouched; and confirm CI `gates` passes on the pull request before merging into `main` with a merge commit.

Related AI-log entry: `A18-harness-post-pr53`. Commit evidence: `15f28e5` (`HARNESS.md`), `afddb06` (initial `AI-LOG.md` entry), followed by the separate forward commits for `brief.md` (`B18-harness-post-pr53`) and the updated `AI-LOG.md` entry (`A18-harness-post-pr53`).

### B20-pa5-task16 - Enable main branch ruleset (O1) and add real-SMTP rule to AGENTS.md (O5)

Contributor: Nguyễn Đình Trung Kiên (24120195)
Date: 2026-12-27 (ICT)
Tool: Antigravity
Model: Gemini Helium (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 16 (O1 + O5) | PA5 team tracker | Improvement task assigned to Kiên: **O1** enables a GitHub branch ruleset on `main` (blocking force-push and deletion, requiring PRs and green CI gates without locking out remaining merges); **O5** adds one Never-list line in `AGENTS.md` forbidding `npm run reminders` against a real SMTP server; update `HARNESS.md` sections 4 and 6 |
| PA5 Task 17 (O2) | PA5 team tracker | Uyên's follow-up task (depends on Task 16): case-insensitive `*.env` hook guard and CI secret-file check |
| PA5 Task 14 | PA5 team tracker | Uyên's PA#5 `SELF_ASSESSMENT_REPORT.md` (depends on Tasks 16 and 17) |
| PA5 Task 18 (Phase 13B) | PA5 team tracker | Diệp's final Node.js 22 fresh-clone verification, refreshed `checks/ci-runs.png`, `client/dist/` smoke check, and `git tag final` (depends on Task 14) |
| PA5 Task 15 | PA5 team tracker | Kiên's final PA#5 submission archive packaging and Classroom turn-in (depends on Task 18) |

#### Prompt

Review the full project context and course requirements across PA#1 through PA#6 from the project links, team tracker, and course documents. Prepare a plan to complete PA5 Task 16 (`O1` and `O5`) and check whether any remaining PA#5 or PA#6 tasks have no pending dependencies and can be bundled safely; leave dependent or teammate-owned tasks untouched. Call out any manual steps that cannot be automated, and hold off on editing `AI-LOG.md` or `brief.md` until explicitly requested.

Execute the approved PA5 Task 16 plan from a clean `kien/...` branch based on `origin/main` (`797d4d7`):

- **O1 (GitHub ruleset):** Create an active branch ruleset `main-protection` on `refs/heads/main` with no bypass actors that blocks branch deletion and force-pushes, requires pull requests using merge commits only with `0` required approving reviews (so remaining team PRs can still merge smoothly), and requires the GitHub Actions `gates` status check.
- **O5 (`AGENTS.md`):** Add one single Never-list line forbidding running `npm run reminders` against a real SMTP server in its own commit with an English body explaining *why*. Skip the five optional omitted trim items documented in `HARNESS.md` section 4 so the change stays strictly within Task 16.
- **`HARNESS.md`:** Update section 4 (rules file timeline) with the new `AGENTS.md` commit and section 6 (human gates and safeguards) with the active `main-protection` ruleset details and the new real-SMTP rule reference, accurately stating remaining limits.
- **GitHub PR:** Commit the `AGENTS.md` and `HARNESS.md` changes separately, push the branch, open a pull request against `main`, and verify CI `gates` runs green. Keep the pull request open for review rather than merging automatically.

#### Execution decisions

- Dependency scan confirmed no other PA#5 task (`17`, `14`, `18`, `15`) or PA#6 task (`1`–`15`) could be bundled safely because each waits on Task 16, teammate ownership, team kickoff decisions, or `git tag final`.
- Created an isolated worktree and branch `kien/pa5-task16-ruleset-smtp` from `origin/main` (`797d4d7`) so the existing unrelated local checkout remained untouched.
- Explicit authorization covered creating the `main-protection` ruleset on GitHub, making the focused local commits, pushing the branch, opening the pull request into `main`, and subsequently adding the paired `brief.md` (`B20-pa5-task16`) and `AI-LOG.md` (`A20-pa5-task16`) entries following the approved defaults (`0` required approving reviews, no bypass actors, skipping the five optional `AGENTS.md` restorations). Merging the pull request and updating the live team tracker were left for explicit follow-up after CI and review.

#### Checking instructions

Verify `gh api repos/tkien-ngdinh/DUKStudio/rulesets` shows `main-protection` (ID `30588167`) active on `refs/heads/main` with `deletion`, `non_fast_forward`, `pull_request` (`required_approving_review_count: 0`, `allowed_merge_methods: ["merge"]`), and `required_status_checks` (`gates`, `integration_id: 15368`); verify `git show dca0815` changes exactly one nonblank line in `AGENTS.md` (`100` total commits, `41` lines, `489` words); verify `git show d5a19de` accurately updates `HARNESS.md` sections 4 and 6; verify `git diff --cached --check` passes and no source/test files changed; and verify GitHub Actions CI (`gates`) passes on the pull request.

Related AI-log entry: `A20-pa5-task16`. Commit evidence: `dca0815` (`AGENTS.md`), `d5a19de` (`HARNESS.md`), followed by the separate forward commits for `brief.md` (`B20-pa5-task16`) and `AI-LOG.md` (`A20-pa5-task16`).

### B21-pa5-task17 - Make the secret-file guard case-insensitive and repeat it in CI (O2)

Contributor: Nguyen Thanh Ha Uyen (24120243)
Date: 2026-12-27 (ICT)
Tool: Claude Code
Model: Claude Sonnet 5.6

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA5 Task 17 (O2) | PA5 team tracker | Uyên's improvement task: case-insensitive secret/env guard in `.githooks/pre-commit`, a matching CI check, and the `HARNESS.md` update |
| PA5 Task 16 | PA5 team tracker | Kiên's `main-protection` ruleset and SMTP rule, merged in PR #59 (`33d1824`); prerequisite of Task 17 |
| PA5 Task 14 | PA5 team tracker | Uyên's `SELF_ASSESSMENT_REPORT.md`, left untouched by this task |

#### Prompt

```text
Carry out PA#5 Task 17 (O2) from the team tracker.

Setup
- Start from the latest origin/main (it must include PR #59) on a new branch uyen/pa5-secret-guards.
- Verify git user.name and user.email are mine before committing.
- Leave the untracked SELF_ASSESSMENT_REPORT.md alone; it belongs to Task 14.

Changes
1. .githooks/pre-commit: make the secret/env file block case-insensitive (PROD.ENV, Marking.env and SERVER.KEY must be blocked). *.env.example must stay allowed.
2. .github/workflows/ci.yml: add a step that fails when a tracked file is .env, .env.*, *.env, marking.env, *.key or *.pem (case-insensitive, except *.env.example). Do not change or weaken the existing gate steps.
3. HARNESS.md:
   - section 2: document the new CI check and update the hook row;
   - section 6: update the hook limits, keeping the ones that remain true (--no-verify still skips the hook locally, matching is by file name only);
   - section 4: move the "PA#5 — Task 16" table below the "Five minor items" subsection, which belongs to the trim.

Verification
- In a disposable clone, try to commit dummy files PROD.ENV and SERVER.KEY with the hook enabled: both must be blocked. Show the real output.
- Run the CI check script locally: it must fail when a dummy env file is tracked and pass on the clean tree, including server/.env.example.
- Never put a real secret in any file, and never push a dummy env or key file to any branch.
- Report anything you could not run as pending.

Commits and PR
- One commit each for the hook, the CI step, HARNESS.md, brief.md and AI-LOG.md, each with an English body explaining why.
- Record this prompt in brief.md and add a paired entry under ## PA#5 in AI-LOG.md (contributor: Nguyen Thanh Ha Uyen, 24120243), with concrete Changed and Rejected lines. Do not edit earlier entries.
- You are authorized to commit, push the branch and open a PR into main. Do not merge it; Kiên reviews.
- After CI finishes, report the run IDs and results.
```

#### Checking instructions

In a disposable clone with no remote, set `core.hooksPath` to `.githooks`, force-add dummy `PROD.ENV` and `SERVER.KEY`, and confirm `git commit` exits `1`. Run the script of the CI step `Check for tracked secret or env files` with a dummy env file tracked (exit `1`) and on the clean tree (exit `0`). Confirm the other `ci.yml` steps are unchanged and check the `HARNESS.md` rows against `a86914d` and `d8bd85c`.

Related AI-log entry: `A21-pa5-task17`.

## PA#6

### B1-pa6-stt1 — Prepare Kiên’s build and workflow review

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-28 ICT.
Tool: Codex.
Model: GPT-6.2 Sol.

In the PA6 team tracker, STT 1 is the shared preparation and build review. STT 2 is Kiên’s real-backend verification of sign-in and roles (F2), staff jobs and uploads (F8), Superadmin settings (F11), and the automated test-protection check (W2.3). The tracker requires all three members to complete STT 1 before STT 2 starts.

**Prompt**

Read `project-links.txt`, the project documents in the parent workspace, the linked team document and tracker, and the repository. Check the PA5 submission and the current PA6 rubric and self-assessment template on Classroom before planning. Identify my first two PA6 assignments. Send the plan for approval first. Include STT 2 only if it can start before all three members finish STT 1.

After approval, complete my part of STT 1 using the PA5 `final` commit as the baseline. Prepare a rubric reading sheet, an F1–F11 review mapped to the applicable R1–R9 and S4/S5 checks, evidence for a primary and backup W1 case, and proposed demo roles for four signed-in windows. Identify gaps in the existing evidence and distinguish PA5 results from PA6 checks that still need to run. Update the STT 1 row to show my progress and what the team still needs to confirm.

**Execution decisions**

- Kiên initially asked to remove the meeting while his preparation was carried out. He later asked to restore the meeting requirement in the tracker and use Vietnamese for the sheet update.
- Kiên asked for a CLI update. The previous `gsheets` command was unavailable in the current shell, and Kiên approved the Drive connector for the update.
- Keep the team’s reading confirmations, evidence decisions and contribution shares open until the members agree. STT 2 remains pending.

Related AI-log entry: `A1-pa6-stt1`.
Commit evidence: `ce62365` is the PA5 baseline. This preparation made no implementation commit.

### B2-pa6-stt2 — Verify F2/F8/F11 on the real back end and add W2.3 test-weakening guard

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-28 ICT.
Tool: Antigravity.
Model: Gemini Helium (Medium) for planning; Gemini Helium (High) for execution.

In the PA6 team tracker, STT 2 is Kiên’s verification of real-backend integration for authentication and roles (F2), staff jobs and preview uploads (F8), and Superadmin accounts and settings (F11), together with adding an automated check in CI and the pre-commit hook that blocks `.skip`, `.only`, and `todo` markers in `server/test/` (rubric criterion W2.3).

**Prompt**

Read `project-links.txt`, the project documents in the parent workspace, the linked tracking sheet, and the repository state to understand all PA6 requirements. Find my PA6 Task 2 (STT 2) and send a thorough plan for approval before making changes.

After approval, decide the remaining implementation details according to the project conventions. Complete STT 2: audit and verify F2, F8, and F11 against the real Express API and PostgreSQL database (fixing any genuine bugs found), and add an automated guard in CI and the pre-commit hook to block `.skip`, `.only`, and `todo` markers in `server/test/`. Write the paired `brief.md` and `AI-LOG.md` entries following the `write-ai-evidence` procedure, include the uncommitted STT 1 branch (`kien/pa6-stt1`), open a pull request, and update the tracking sheet when finished.

**Execution decisions**

- Committed the existing STT 1 evidence (`brief.md` and `AI-LOG.md`) on `kien/pa6-stt1` as `4b6ffe3`, then branched `kien/pa6-task2-auth-staff-admin-w23` from it in a separate worktree so both tasks stay cleanly separated in one pull request.
- Implemented the W2.3 guard as a single zero-dependency Node script (`tools/check-no-skipped-tests.mjs`) shared by `npm run test:guard`, `npm run check`, `.github/workflows/ci.yml`, and `.githooks/pre-commit`.
- Left `HARNESS.md` updates for STT 7 (the dedicated W2/W3 evidence task) and kept `server/src/`, `client/src/`, `docs/api/`, seed data, and `server/test/` untouched because no defects were found in F2, F8, or F11.
- Used a disposable local PostgreSQL 16 database for local verification and relied on GitHub Actions CI for Node 22 and PostgreSQL 17.
- Kiên explicitly authorized committing, opening a pull request, and updating the PA6 tracking sheet upon completion.

Related AI-log entry: `A2-pa6-stt2`.
Commit evidence: `4b6ffe3` (STT 1 evidence) and `e437ad1` (W2.3 guard in script, `package.json`, CI, and pre-commit hook).

### B3-pa6-stt2-review — Address PR #63 review feedback on the W2.3 test guard

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-29 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

In the PA6 team tracker, STT 2 covers Kiên’s verification of F2, F8, and F11 and the automated test-protection check required by rubric criterion W2.3. Pull request #63 (`kien/pa6-task2-auth-staff-admin-w23`) received a non-blocking review from Nguyễn Thanh Hạ Uyên identifying five static bypasses in `tools/check-no-skipped-tests.mjs` and recommending a runtime summary check in GitHub Actions CI.

**Prompt**

Review Uyên’s feedback on PR #63 and fix every valid issue in the W2.3 guard and CI configuration. Push the fixes to `kien/pa6-task2-auth-staff-admin-w23` and reply on PR #63 explaining the changes and requesting follow-up review.

**Execution decisions**

- Fixed all five static bypasses in `tools/check-no-skipped-tests.mjs` (regex literals containing quotes or backticks, bracket access `test["skip"]`, quoted option keys `{ "skip": true }`, property references `const later = test.skip`, and shorthand options `{ skip }` inside test-runner calls) and deduplicated `.skip(` / `.skip` reports.
- Added runtime assertions in `.github/workflows/ci.yml` (`Run test gate`) verifying `tests >= 1`, `skipped 0`, `todo 0`, and `cancelled 0` from the actual `node --test` summary (matching both TAP `#` and spec `ℹ` prefixes).
- Kept the static option check strict on truthy/string values (`skip: "reason"`, `todo: "reason"`), left `client/src/pages/LoginPage.jsx` unchanged as agreed, and kept `server/src/`, `client/src/`, and `server/test/` untouched.
- After Uyên confirmed both follow-up CI runs passed and requested the paired records, added this `B3-pa6-stt2-review` entry and appended a dated CI-outcome line under `A3-pa6-stt2-review` without rewriting the earlier entry.

**Checking instructions**

- Verify `npm run test:guard`, `npm run format:check`, `npm run lint`, and Prettier on `tools/check-no-skipped-tests.mjs` all exit `0`.
- Verify disposable red/green test files catch all eight forbidden cases (exit `1`, no duplicate lines) and pass clean comments, strings, destructuring, `/['"`]/`, division `10 / 2`, and `{ skip: false, "todo": false }` (exit `0`).
- Verify GitHub Actions CI passes both `test:guard` and the runtime `node --test` summary assertions on Node 22 and PostgreSQL 17.

Related AI-log entry: `A3-pa6-stt2-review`.
Commit evidence: `d3bd153` (W2.3 guard and CI summary fixes), `aecef10` (`A3-pa6-stt2-review` log), and green CI runs `52398746232` (push) and `52398751857` (PR #63).

### B4-pa6-stt3 — Verify and fix the Admin, payment and reminder features on the real back end

Contributor: Nguyen Thanh Ha Uyen (24120243).
Date: 2026-12-29 ICT.
Tool: Claude Code (VS Code extension).
Model: Claude Opus 5.6.

In the PA6 team tracker, STT 3 is Uyên's verification of F4, F5, F6, F10 and rules R1, R2, R4, R7, R8 and R9 against Express and PostgreSQL. The prompt asks for this entry to be `B3-pa6-stt3`; PR #63 already used `B3`, so the next free ID is used, as the prompt allows.

**Prompt**

Carry out PA#6 STT 3 from the team tracker: verify, and fix where genuinely broken, the Admin, payment and reminder features on the real back end (Express + PostgreSQL, not the mock).

Goal
F4, F5, F6 (Admin side) and F10 each reach the rubric's "Full" level: they work through the real API, in the Admin's own signed-in window, and the data survives a reload. Rules R1, R2, R4, R7, R8 and R9 are enforced by the API, not only by the screen.

Setup
- Read AGENTS.md, BACKEND.md, FRONTEND.md sections 5 and 7, and docs/api/03 to 07.
- brief.md has an uncommitted local change that is not part of this task. Show it to me and do not commit, discard or overwrite it. Work in a separate git worktree.
- Branch uyen/pa6-task3-admin-payments from the latest origin/main. Check whether PR #63 is merged; if it is still open, do not copy its changes, and tell me.
- Verify that git user.name and user.email are mine.
- Use new disposable PostgreSQL 17 databases, one for npm test and one for the live run. Never reset the database my server/.env points to. Never print or commit .env values.
- Set APP_NOW=2026-10-23T14:00. Build the client and serve it with vite preview on port 4173, matching VNP_RETURN_URL.

Check in the browser and by direct API calls, reloading after every change
1. F4: the list shows all four statuses (Chưa trả lời, Đang tư vấn, Đã chốt lịch, Hoàn thành); open a conversation, reply, and the reply persists.
2. F5/R1: 09:00 on 2026-10-24 clashes, names Mai and 08:00-12:00, and suggests a free time in words; also check a photographer clash, a room clash and a time outside opening hours. Propose a free time in the chat.
3. F6/R2: Tạo booking is disabled with a visible reason when there is no proposal, a pending one or a declined one. A direct POST /api/bookings in those states returns 409. After the customer agrees, the booking is created once, linked to the conversation, in Chờ cọc 30%.
4. R4/R8: a failed or cancelled payment keeps Chờ cọc 30% and shows a message; a successful one gives Đã đặt lịch and holds the slot. A tampered amount or signature is refused, and a repeated return is applied once. If the slot was taken in the meantime, the booking stays Chờ cọc 30% and says why.
5. F10/R7: the payment status is shown; rescheduling into a clash is refused with the reason and keeps the old slot; rescheduling to a free time works; cancelling frees the slot and removes unsent reminders; the final link is saved and is refused when added too early.
6. R9: with Mailpit on 127.0.0.1:1025 only, npm run reminders sends a due reminder once, a second run sends nothing, a cancelled booking gets none, and GET /api/reminders shows the matching e-mail status. Confirm SMTP_HOST is local before running it.

For the real VNPay sandbox, prepare the booking and stop at the payment page. I will complete one cancelled and one successful payment myself. Do not report a self-signed return as a real sandbox payment.

If you find a bug
- Report the reproduction, the cause and the proposed fix, then wait for my approval before changing code.
- After approval, commit a failing test first, then the fix in a separate commit. For a client-only bug, record the browser steps before and after instead.
- Only touch files the bug needs. Do not edit or weaken existing tests, seeds, lint rules or CI. Do not change docs/api/, server/db/schema.sql or dependencies without asking me.
- Do not invent a bug or refactor working code. If a feature works, say so and leave it.
- Report bugs in F1, F2, F3, F7, F8, F9 or F11 to me instead of fixing them; they belong to Kiên or Diệp.

Done when
- Every item above has an observed result: pass, fixed (with commit), or known limitation.
- npm run format:check, npm run lint and npm test pass, and git diff origin/main -- server/test shows no weakened test.
- Remaining limitations are listed for slide 3 and "What does not work yet". Assess at least the missing "Gửi lỗi" reminder status.
- Anything not run is reported as pending, never as passed.

Evidence and PR
- Under ## PA#6, add this prompt to brief.md (B3-pa6-stt3) and a paired entry to AI-LOG.md (A4-pa6-stt3), in separate commits, with concrete Changed and Rejected lines that match real commit SHAs. If an ID is already taken, use the next free one. Do not edit earlier entries.
- Contributor: Nguyen Thanh Ha Uyen (24120243).
- You may commit, push this branch and open a PR into main. Do not merge it and do not edit the tracker.
- When CI finishes, give me the run link, a table of results per feature and rule, and a short Vietnamese note I can paste into the tracker.

**Execution decisions**

- Uyên approved fixing three bugs (Admin cannot see an unapplied deposit, Admin cannot see a late payment, no new reminder after a reminded booking moves) and recording two known limitations (`reconciliationPayments`, the "Gửi lỗi" status). `main` was pulled after PR #63 was merged and before any code changed.
- `brief.md` had no uncommitted change when the task started: the file matched `origin/main` and the stash was empty.
- The payment results used in the scripted checks were signed by us with the sandbox secret. They are reported as simulated, not as real sandbox payments.

**Checking instructions**

- `npm run format:check`, `npm run lint`, `npm run test:guard` and `npm test` exit `0`.
- `git diff origin/main -- server/test` shows one added test and no changed or removed line.
- On the Admin booking page, a deposit whose slot was taken and a payment received after its deadline are both visible after a reload.

Related AI-log entry: `A4-pa6-stt3`.
Commit evidence: `db22e65` (failing R9 test), `3f4b8bc` (R9 fix), `602f2c8` (Admin booking page), `9c2026c` (rebuilt `client/dist`).

### B5-pa6-stt3-review — Address Diệp's review of PR #64

Contributor: Nguyen Thanh Ha Uyen (24120243).
Date: 2026-12-29 ICT.
Tool: Claude Code (VS Code extension).
Model: Claude Opus 5.6.

**Prompt**

Address Diệp's review of PR #64 (PA#6 STT 3, review at 8068d92) on branch uyen/pa6-task3-admin-payments.

Read the full review with gh first. Verify each point against the code and docs/api/ before changing anything. If a point is wrong, do not apply it; tell me why.

Setup
- Work in a separate worktree on the existing branch, and verify that git user.name and user.email are mine.
- Merge origin/main only if the PR conflicts. No amend, rebase or force-push.

Changes
1. client/src/pages/admin/AdminBookingDetailPage.jsx: always show that the unapplied deposit was received, but show "Đổi sang giờ trống để áp dụng cọc." only when the booking is not "Đã hủy". For a cancelled booking, say "Booking đã hủy — xử lý hoàn tiền ngoài hệ thống." Leave the latePayments wording as is.
2. BACKEND.md section 10: add the R9 reschedule limitation with its exact condition: no second e-mail is sent when the new due_at is at or before the previous sent_at. Do not change the reminder logic.
3. Rebuild client/dist in its own commit.
4. PR description: correct the R9 condition and align the limitations with BACKEND.md section 10.

Do not change server/src, docs/api/, schema.sql, seeds, dependencies or any test. Stop and ask me if a point seems to need that.

Checks
- On a disposable database, reproduce a paid_unapplied deposit through the API. Check the Admin booking page in the browser before and after cancelling, with a reload each time. Never reset the database in my server/.env. State clearly if the VNPay return was self-signed.
- Run the W3C Nu validator locally on the rendered Admin booking page.
- Run format:check, lint, test:guard and npm test. Confirm these follow-up commits change nothing in server/test.
- Report anything not run as pending.

Evidence
- Append a follow-up prompt entry to brief.md and a paired entry to AI-LOG.md under ## PA#6. Use the next free IDs, also checking the ones used in PR #65. Do not edit existing entries; correct the R9 wording and mention the omitted commit 8f7cace in the new ones.
- Changed and Rejected must match real commits. Credit Diệp's review for the findings, and do not invent a rejection.
- Use separate commits for the UI fix, dist, BACKEND.md, brief.md and AI-LOG.md, each with a short English body explaining why.

You may commit, push this branch, edit the PR description and post one English reply to Diệp's review listing each point, its outcome and its commit. Do not merge and do not edit the tracker. When CI finishes, give me the run link and a short summary.

**Execution decisions**

- All four review points were checked against the code and `docs/api/` first, and all four were correct.
- `origin/main` was not merged: GitHub reported PR #64 as mergeable, without conflicts.
- PR #65 uses `A24-pa6-customer-integration` and `B22-pa6-customer-integration`, so the next free IDs on this branch are `A5` and `B5`.
- The two VNPay returns in the browser check were signed by us with the sandbox secret. They are simulated, not real sandbox payments.

**Checking instructions**

- Open `/admin/bookings/:id` for a booking with an unapplied deposit, cancel it and reload. The received amount stays visible, and the text changes from moving the booking to the refund outside the system.
- `git diff 8068d92..HEAD -- server docs/api` is empty.
- `npm run format:check`, `npm run lint`, `npm run test:guard` and `npm test` exit `0`.

Correction to `B4-pa6-stt3`: its commit evidence omits `8f7cace`, which recorded the first two PA6 limitations in `BACKEND.md`, section 10.

Related AI-log entry: `A5-pa6-stt3-review`.
Commit evidence: `3e5300a` (Admin booking page), `ec11856` (rebuilt `client/dist`), `c22f60b` (`BACKEND.md`).

### B22-pa6-customer-integration - Fix customer integration bugs and layout issues (F1, F3, F6, F7, F9)

Contributor: Duong Thi Bich Diep (24120247)
Date: 2026-12-29 (ICT)
Tool: Antigravity
Model: Gemini Neon (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PA6 Customer Integration | PA#6 team tracker | Real back-end testing, bug fixes, and layout improvements for customer flows: F1, F3, F6 (customer), F7, F9 (with rules R2, R3, R4, R5, R6, R8, R9) |
| W1 | PA#6 rubric | Full workflow evidence chain: checkpoint before handoff (`ce62365`), brief (`B22`), checks, review, and paired `AI-LOG.md` entry (`A24`) |

#### Prompt

```text
Execute the approved PA#6 customer integration fix plan on branch diep/pa6-customer-integration created from clean main checkpoint ce62365.

Goals
- BE-1: Format dates as DD/MM/YYYY instead of YYYY-MM-DD in auto-generated Vietnamese chat messages in server/src/routes/conversations.js (proposeTime default text) and server/src/routes/bookings.js (reschedule system messages).
- FE-1 (F7): Fix unreadable white-on-white payment method <select id="deposit-method"> text inside the blue booking summary card by applying className="booking-select", ensuring dark option text on white background, and keeping its label legible.
- FE-2 (F1): Display catalog.extras on HomePage without requiring sign-in.
- FE-3 (F7): Apply payment-result-card--failure styling on PaymentResultPage when payment.status !== "paid".
- FE-4 (F3/F6): Replace local formatTime() (missing year) in CustomerChatPage with shared formatDateTime() (HH:MM DD/MM/YYYY) from client/src/utils/format.js.
- FE-5 (F1): Display review dates with formatDate(rev.date) while preserving dateTime={rev.date}.
- FE-6 (F7): Hide the "Thư viện ảnh" CTA on MyBookingsPage for cancelled bookings ("Đã hủy" / "Đã huỷ").
- FE-7 (F9): Remove duplicated selectionError/selectionSuccess banners in CustomerGalleryPage and treat "Đã hủy" as selection-locked.
- UI-1 (F3/F6): Constrain .inpage-chat .chat-messages height with vertical scrolling, prevent .chat-state pill wrapping on mobile, and align .inquiry-form-card width on desktop.
- UI-2 (F9): Keep the 70% payment CTA button content-sized (align-self: flex-start), add gap/wrap to .gallery-photo-meta with compact preview label (title preserves preview id), widen desktop preview cards, and tighten mobile breadcrumb spacing.
- UI-3 (F7): Add gap to .reminder-meta-item so labels do not stick to values, add balanced dividers in the 3-column price breakdown, and use auto-fit desktop booking grid so one booking balances the reminders section.
- UI-4 (F7): Highlight .deposit-row and label "thanh toán bây giờ" only when awaiting 30% deposit, stack booking cost rows cleanly below 480px, and remove the duplicate bottom back link.
- UI-6 (F1): Map raw sample photo category slugs to Vietnamese labels, balance single-package service grids with .packages--single, and prevent review stars from wrapping awkwardly.
- UI-7 (F1/F7/F9): Replace internal course labels (< G7 >, < G9 · Khách hàng >) and assignment wording on HomePage sample photos with customer-facing Vietnamese text.

Allowed files
- brief.md (this commit)
- server/src/routes/conversations.js
- server/src/routes/bookings.js
- client/src/pages/HomePage.jsx
- client/src/pages/CustomerChatPage.jsx
- client/src/pages/CustomerBookingDetailPage.jsx
- client/src/pages/MyBookingsPage.jsx
- client/src/pages/PaymentResultPage.jsx
- client/src/pages/CustomerGalleryPage.jsx
- client/src/styles/style.css
- client/src/styles/customer-bookings.css
- client/dist/ (separate build commit after client changes)

Strict constraints
- Do NOT edit docs/api/*, docs/pa1/*, server/db/schema.sql, server/scripts/seed.js, server/test/*, client/src/components/Layout.jsx (shared shell/G2 owned by Kiên; duplicate login button and mobile header height reported separately), AuthContext.jsx, ProtectedRoute.jsx, api/client.js, .github/*, eslint.config.mjs, .prettierrc.json, package.json, or lockfiles.
- Do NOT change any API contract field or HTTP status (keep server-side 409 check on POST /api/payments/remaining for R6 when photographer job is incomplete).
- Do NOT commit or expose server/.env or real credentials.
- Make focused local English commits explaining why; do NOT push or merge without explicit review/authorization.
- Use Mailpit only for R9 reminder testing; never hit a real SMTP server.

Done criteria and verification
- npm run format:check and npm run lint exit 0.
- npm test passes 207/207 (0 failed/skipped/todo) on Node 22 + PostgreSQL 17 with APP_NOW=2026-10-23T14:00.
- npm --prefix client run build succeeds and client/dist/ is rebuilt in its own commit.
- node tools/contract-check.mjs passes with 0 FAIL on a freshly seeded database.
- Live E2E reload matrix (F5) and desktop (1280x800) + mobile (390x844) layout checks pass for F1, F3, F6 customer, F7, and F9, including R2, R3, R4, R5, R6, R8, and R9 checks.
- Stop after local commits and verification for human diff review (W1.4) before appending AI-LOG.md (A24-pa6-customer-integration, W1.5) and pushing.
```

#### Checking instructions

Compare `git diff ce62365..HEAD -- server/test docs/api client/src/components/Layout.jsx` (must be empty), review each focused commit via `git log --stat ce62365..HEAD`, confirm `format:check`, `lint`, Node 22 `npm test`, `contract-check.mjs`, client build, and live browser reload checks all pass.

Pre-handoff checkpoint: `ce62365`. Planned AI-log entry: `A24-pa6-customer-integration`.

### B23-pa6-pr65-review-fixes - Address Kiên's PR #65 review findings and sync with main

Contributor: Duong Thi Bich Diep (24120247)
Date: 2026-12-29 (ICT)
Tool: Antigravity
Model: Gemini Neon (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #65 review | GitHub review `pullrequestreview-6541279802` by `@tkien-ngdinh` | `CHANGES_REQUESTED` review on PR #65 covering merge conflicts with `origin/main` (`8df9311`), W2.3 CI gap, and customer UI copy/state fixes |
| W1 | PA#6 rubric | Follow-up prompt brief (`B23`) paired with `A25-pa6-pr65-review-fixes` without editing `B22` or `A24` |

#### Prompt

```text
Address Kiên's (@tkien-ngdinh) CHANGES_REQUESTED review on PR #65 on branch diep/pa6-customer-integration without rebasing, amending, or force-pushing.

Goals
- Blocking #1: Merge origin/main (8df9311) forward to resolve conflicts in brief.md, AI-LOG.md, and client/dist/, preserving all entries from origin/main (B1-B5, A1-A5) and this branch (B22, A24) verbatim, and picking up PR #63 (W2.3 test:guard and CI test-summary assertion) and PR #64.
- Blocking #2 (CustomerGalleryPage.jsx): Define isCancelled covering both "Đã hủy" and "Đã huỷ", use it in isSelectionLocked, branch the lock banner copy for cancelled bookings, and branch the empty preview state so cancelled bookings do not say the photographer is still processing photos.
- Blocking #3 (CustomerBookingDetailPage.jsx): Exclude unappliedDeposit from isAwaitingDeposit and update the 30% deposit row <dt> label for cancelled (with and without unappliedDeposit), unappliedDeposit awaiting reschedule, awaiting deposit, and paid states.
- Non-blocking #1 (CustomerBookingDetailPage.jsx): Check isCancelled before booking.unappliedDeposit in the bottom status/action block so a cancelled booking with an unapplied deposit shows the cancel reason and the refund-outside-system note instead of "liên hệ đổi giờ".
- Non-blocking #2 (MyBookingsPage.jsx): Hide the pink "Thanh toán cọc 30%" CTA when b.unappliedDeposit is present.
- Non-blocking #3 (PaymentResultPage.jsx): Keep payment.status === "pending" neutral instead of applying payment-result-card--failure.
- Non-blocking #4 (HomePage.jsx, style.css): Add a short microcopy line under "Dịch vụ phối hợp thêm (Extras)" clarifying that extras are coordination notes and do not add to fixed package prices.
- Skip Non-blocking #5 (duplicate formatDateVn in bookings.js and conversations.js) to keep the diff tight and avoid touching server/src.
- Non-blocking #7: Preserve B22 and A24 untouched and record this follow-up in B23 (brief.md) and A25 (AI-LOG.md).

Allowed files
- brief.md (this commit)
- client/src/pages/CustomerGalleryPage.jsx
- client/src/pages/CustomerBookingDetailPage.jsx
- client/src/pages/MyBookingsPage.jsx
- client/src/pages/PaymentResultPage.jsx
- client/src/pages/HomePage.jsx
- client/src/styles/style.css
- client/dist/ (separate build commit after client changes)
- AI-LOG.md (single follow-up commit A25-pa6-pr65-review-fixes)

Strict constraints
- Do NOT rebase, amend, or force-push.
- Do NOT edit docs/api/*, docs/pa1/*, server/db/schema.sql, server/scripts/seed.js, server/test/*, server/src/*, client/src/components/Layout.jsx, AuthContext.jsx, ProtectedRoute.jsx, api/client.js, .github/*, eslint.config.mjs, .prettierrc.json, package.json, or lockfiles.
- Do NOT edit or delete any existing entry in brief.md or AI-LOG.md (git diff --numstat pa4 -- AI-LOG.md must show 0 deletions).
- Do NOT commit or expose server/.env or real credentials.
- Do NOT merge PR #65.

Done criteria and verification
- npm run format:check, npm run lint, and npm run test:guard exit 0.
- Node 22 npm test passes (208/208, 0 failed/skipped/todo) against PostgreSQL 17 with APP_NOW=2026-10-23T14:00.
- client/dist/ is rebuilt in its own commit and git diff origin/main..HEAD on protected paths is empty.
- Push forward to origin/diep/pa6-customer-integration, confirm updated GitHub Actions gates CI passes (including W2.3 test:guard), and post one English reply summarizing outcomes on PR #65.
```

#### Checking instructions

Inspect `git log --oneline 18774be..HEAD`, verify `git diff origin/main..HEAD -- docs/api docs/pa1 server/db/schema.sql server/scripts/seed.js server/test client/src/components/Layout.jsx client/src/context/AuthContext.jsx client/src/components/ProtectedRoute.jsx client/src/api/client.js .github eslint.config.mjs .prettierrc.json package.json` is empty, verify `git diff --numstat pa4 -- AI-LOG.md` has `0` deletions, and verify `format:check`, `lint`, `test:guard`, Node 22 `npm test`, and updated CI (`gates`) all pass.

Merge commit: `18774be`. Planned AI-log entry: `A25-pa6-pr65-review-fixes`.

### B24-pa6-stt4-live-evidence - Run full STT 4 live reload E2E, 8b00343 spot-checks, and local Nu validation

Contributor: Duong Thi Bich Diep (24120247)
Date: 2026-12-29 (ICT)
Tool: Antigravity
Model: Gemini Neon (High)

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #65 re-review | `@tkien-ngdinh` review at `dfd4eac` | Confirmed all code fixes and W2.3 CI passed; requested full PA#6 STT 4 live reload evidence (F3 structured request, F7 deposit fail/success + reminders, F9 31-preview R5/R6 + `Nhận ảnh`, `8b00343` UI spot-checks, local `vnu.jar`, and updated PR #65 description) |
| W1 | PA#6 rubric | Paired brief (`B24`) and AI-log (`A26-pa6-stt4-live-evidence`) recording verification evidence without changing code |

#### Prompt

```text
Execute Option A to close 100% of PA#6 STT 4 live completion evidence on PR #65 (head dfd4eac) without modifying application code, contracts, server/.env, or gradstudio_dev.

Goals
- Run live E2E + F5 reload verification on an isolated disposable PostgreSQL 17 database (gradstudio_stt4_e2e) and Mailpit (127.0.0.1:1025) only:
  1. F3: submit the structured booking request form (POST /api/conversations with package, preferred date/time, and >=2 extras) and confirm persistence after F5 reload.
  2. F7: verify customer deposit failure (self-signed vnp_ResponseCode=24 & vnp_TransactionStatus=02), deposit success (self-signed vnp_ResponseCode=00 & vnp_TransactionStatus=00), and /my-bookings reminders list ("Chờ gửi" -> Mailpit reminders.js -> "Đã gửi") across F5 reloads. State clearly that VNPay returns in this disposable run are self-signed (simulated), citing Uyên's real sandbox deposit in A4-pa6-stt3.
  3. F9: upload 31 real PNG previews for GS-1024 (maxSelect=30), verify UI blocks selecting the 31st (R5), save 30 and reload (F5), confirm 409 refusal on 70% payment while photographer job is incomplete (R6), complete job, settle 70% (self-signed), reload to confirm lock and disabled "Nhận ảnh" before finalLink, attach finalLink, click "Nhận ảnh", and reload (F5) to confirm "Hoàn thành".
  4. Spot-check 8b00343 UI branches using a real API-created paid_unapplied clash booking before and after Admin cancellation plus the cancelled gallery view after F5 reloads.
- Run local W3C Nu validator (vnu.jar) on the rendered HTML of all tested customer pages (saved in scratch, never committed).
- Clean up gradstudio_stt4_e2e and Mailpit test mail, and restore the normal Express server.
- Append B24 (brief.md) and A26 (AI-LOG.md, single commit, 0 deletions since pa4), forward-push, watch CI green, update PR #65 description, and post one English reply inviting @tkien-ngdinh to approve and merge.

Strict constraints
- Do NOT edit client/src, client/dist, server/, docs/api/, or any protected path unless vnu.jar reports a genuine HTML error.
- Do NOT rebase, amend, or force-push.
- Do NOT read, touch, or commit server/.env, and do NOT mutate gradstudio_dev.
- Do NOT edit existing brief.md or AI-LOG.md entries (B1-B5, B22, B23, A1-A5, A24, A25).
- Do NOT merge PR #65.
```

#### Checking instructions

Verify `git diff dfd4eac..HEAD -- client server docs/api` is empty, `git diff --numstat pa4 -- AI-LOG.md` has `0` deletions, `npm run format:check`, `npm run lint`, `npm run test:guard` exit `0`, and updated CI (`gates`) passes.

Baseline head before this evidence pass: `dfd4eac` (CI runs `52497638685` push and `52497643310` PR, both `SUCCESS`). Planned AI-log entry: `A26-pa6-stt4-live-evidence`.

### B25-pa6-stt6-evidence — Prepare the W1 and W4 evidence pack

Contributor: Nguyen Thanh Ha Uyen (24120243).
Date: 2026-12-30 ICT.
Tool: Claude Code (VS Code extension).
Model: Claude Opus 5.6.

**Prompt**

```text
Prepare the evidence pack for PA#6 STT 6: rubric rows W1.1-W1.5 (16 points) and W4.1-W4.3 (6 points).

This is a read-only audit. Do not edit tracked files, commit, push, or change the tracker. Fetch origin and read everything at the current origin/main; report its SHA, its CI run, and whether its code is identical to the frozen build bbd7a8c.

Primary W1 case to verify: PR #64 (STT 3).
- W1.1: brief.md B4-pa6-stt3. Point to the goal, the constraints and the "done when" lines. Note that it was committed (49bce76) after the code.
- W1.2: baseline 19cbcd4, the parent of db22e65. Give the git diff that isolates the assistant's code.
- W1.3: red test db22e65, fix 3f4b8bc, and the CI runs. Say whether the red result has a saved trace or only a log entry.
- W1.4: the assistant's 602f2c8, corrected in 3e5300a after Diệp's review. Separate this from rejected attempts that were never committed.
- W1.5: AI-LOG.md A4-pa6-stt3 and A5-pa6-stt3-review. Check every SHA and claim against the commits, including the correction A5 makes to A4.

Backup W1 case: compare Diệp's PR #65 (B22/B23, A24/A25) with the PA#4 SMTP port fix (d234aae to 15d35c6, A46-task22). Recommend one and state its weakest row.

W4
- W4.1: choose 3 Changed/Rejected lines, preferably from different members, that match real commits.
- W4.2: choose one human gate from HARNESS.md section 6, AGENTS.md or AI-LOG.md. It must show what the assistant could not decide, who approved it and where that is recorded. If the approver is only implied, say so. Give one backup.
- W4.3: verify A27-pa6-stt5-manual-e2e (Tool: none), its reason, and how A28 separates the later AI wording edits.

Rules
- Open every SHA, file, line and link yourself. Never invent or guess one.
- Give the honest expected score per row (Full, Partial or None) and the reason. Flag every mismatch instead of smoothing it over.
- If a gap needs a repository change, propose it and stop; do not make it.

Output
Write local-notes/pa6-w1-w4-evidence.md (git-ignored), in Vietnamese with technical terms in English. For each row: what to say in 1-2 sentences, the SHA, file:line, a command to copy (use git --no-pager), the CI or PR link, the expected score and the weak point. Add a 2-minute speaking order for W1 and W4, and 8 likely examiner questions with the file or commit where I can find each answer. Do not write answers for me to memorize.

Finish with a short Vietnamese summary I can paste into the tracker, and draft brief.md/AI-LOG.md entries in chat only.
```

**Execution decisions**

- Evidence was read at `a7691dd`. Its code is identical to the frozen build `bbd7a8c`; only `AI-LOG.md` differs.
- The assistant recommends PR #65 as the backup W1 case. The team still has to confirm the primary and the backup case.
- The evidence pack stays a git-ignored local note.
- This entry and `A29-pa6-stt6-evidence` were added after the audit, at Uyên's request.

**Checking instructions**

- `git diff --stat bbd7a8c a7691dd` lists `AI-LOG.md` only.
- Every SHA cited in `A29-pa6-stt6-evidence` resolves to a commit in `main`.

Related AI-log entry: `A29-pa6-stt6-evidence`.

### B6-pa6-stt7 — Assemble the read-only W2 and W3 workflow evidence package

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-30 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| STT 7 | PA#6 team tracker (row 9) | Kiên's read-only workflow evidence package for rubric criteria W2 (12 points) and W3 (6 points) on the frozen demo commit |
| STT 2 | PA#6 team tracker (row 4) | Kiên's earlier real-backend verification of F2, F8, and F11 plus the automated test-guard added for W2.3 (`e437ad1`, `d3bd153`) |
| STT 3 / STT 4 / STT 5 | PA#6 team tracker | Team PA#6 integration checks and demo freeze (PR #64, PR #65, PR #66) referenced by W2.1 and W3.3 |
| W2.1–W2.3 | PA#6 workflow rubric | Automated gates: green CI/test run on the demo commit (W2.1), a red automated check caused by assistant-produced code followed by a green fix (W2.2), and a rule plus active check blocking skipped/focused/weakened tests (W2.3) |
| W3.1–W3.3 | PA#6 workflow rubric | Rules file: project-specific `AGENTS.md` (W3.1), a commit updating `AGENTS.md` after a concrete incident (W3.2), and one rule line that changed the outcome of a later concrete case (W3.3) |

*(Note: `B6-pa6-stt7` and `A6-pa6-stt7` are document entry IDs in `brief.md` and `AI-LOG.md`, distinct from tracker row code `STT 7`.)*

#### Prompt

Read the local team project-links note, the project documents in the parent workspace, the linked tracking sheet, the linked team document, and the repository to understand the full PA#6 context and requirements. Find my PA#6 Task 7 (`STT 7`), prepare a thorough completion plan first, and wait for my approval before executing.

After approval, complete `STT 7` thoroughly as a read-only verification against the latest `origin/main` demo commit (`a7691dd`, frozen application code `bbd7a8c`), without modifying application code, tests, contracts, `AGENTS.md`, or `HARNESS.md`. Verify every SHA, file path, line number, commit body, and GitHub Actions CI run across W2.1–W2.3 and W3.1–W3.3, cross-check all citations against `HARNESS.md`, document any PA#5-to-PA#6 drift, and record the paired `brief.md` and `AI-LOG.md` entries honestly. Stop and ask before making any decision that requires separate authorization.

#### Execution decisions

- Created a clean separate Git worktree on branch `kien/pa6-task7-w2-w3-evidence` from `origin/main` (`a7691dd`) so the existing root checkout (`uyen/task35-ai-log-format`, `06f2f85`, with an untracked `SELF_ASSESSMENT_REPORT.md`) remained untouched.
- Kept `HARNESS.md`, `AGENTS.md`, `client/`, `server/`, `docs/api/`, `server/test/`, `package.json`, `.github/`, `.githooks/`, and `tools/` completely unchanged to preserve the frozen PA#6 demo code established in `STT 5` (`bbd7a8c`). (An initial commit `13fd870` updated `HARNESS.md`, and commit `4a62e82` restored it to the exact `main` version after PR #67 review kept `STT 7` strictly scoped to `brief.md` and `AI-LOG.md`.)
- Prepared a separate local quick-reference note excluded from Git, and put the complete verified W2/W3 evidence and `HARNESS.md` PA#5-to-PA#6 reconciliation directly in `A6-pa6-stt7` so reviewers can verify everything from the repository alone.
- Kiên explicitly authorized committing the Task 7 updates into one pull request (`kien/pa6-task7-w2-w3-evidence` → `main`), requesting review from Nguyễn Thanh Hạ Uyên (`nguyenthanhhauyen`), setting tracker row 9 (`STT 7`) to `Đang feedback`, checking the parent `final/` folder for the updated Classroom rubric PDF, and pushing the PR #67 review fixes.
- Merged `origin/main` (`15ae5eb`, PR #68) forward into this branch without rebasing or force-pushing, keeping both PR #68's (`B25-pa6-stt6-evidence`, `A29-pa6-stt6-evidence`) and PR #67's entries verbatim.
- Recorded honestly that the two updated Classroom PA#6 PDF links cited in the team's earlier preparation note returned HTTP `404` on the connected Drive account and that `final/` contains only lecture notes (`CSC13008 *.md`, Sessions 7–11), not the Classroom rubric PDF; verification relied on the `PA#6` tracking sheet criteria and the preparation summary.

#### Checking instructions

- Confirm every SHA cited in `A6-pa6-stt7` and every 7-hex SHA in `HARNESS.md` resolves to a real commit in Git.
- Confirm `git diff origin/main..HEAD` touches only `brief.md` and `AI-LOG.md` (no changes to `HARNESS.md`, `client/`, `server/`, `docs/api/`, `AGENTS.md`, or gate configs).
- Confirm `git diff --numstat pa4 -- AI-LOG.md` reports `0` deletions and `git diff --check` exits `0`.
- Confirm `node tools/check-no-skipped-tests.mjs` exits `0` on the clean worktree and that `git diff bbd7a8c origin/main` is empty across code, tests, contracts, and gate configs.

Related AI-log entry: `A6-pa6-stt7`.
Commit evidence: focused commits on `kien/pa6-task7-w2-w3-evidence` (`brief.md`, `AI-LOG.md`, and `4a62e82` restoring `HARNESS.md` to `main`) in PR #67 to `main` (review requested from `nguyenthanhhauyen`).

### B7-pa6-stt8 — Complete PA#6 Group A frontend UI/UX polish (`D1`–`D6`, `U1`–`U8`, `#4`, `#10`, `E5`–`E7`, `F§7`)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| STT 8 | PA#6 team tracker (row 10) | Kiên's PA#6 UI/UX polish task after the 2026-12-30 demo rehearsal and the `STT 5` manual audit, implemented as PR Polish 1 (Group A, pure frontend/CSS) |
| `D1`–`D6` | Team PA#6 polish backlog (shared outside Git) | Six UI items from the 2026-12-30 demo rehearsal: clash-result spacing (`D1`), clash-form dropdown alignment (`D2`), `<select>` right-edge chevron spacing (`D3`), Vietnamese-only payment return messages (`D4`), single-card width on `/my-bookings` (`D5`), and payment-method dropdown contrast (`D6`) |
| `U1`–`U8` | Team PA#6 polish backlog | Eight matching frontend issues found across `client/src/`: single-card width on `/staff/jobs` (`U1`), remaining `<select>` elements and duplicate `.booking-select` CSS (`U2`), two-column form alignment in `/chat` and `/admin/bookings/:id` (`U3`), English API error text rendered on Vietnamese screens (`U4`), `pending`/error styling on `/thanh-toan/ket-qua` (`U5`), remaining internal labels, brand title, and raw role codes (`U6`), 14 undefined CSS custom properties (`U7`), and unstyled preview retry button / raw error text (`U8`) |
| `#4`, `#10`, `E5`–`E7`, `F§7` | `STT 5` audit and `FRONTEND.md §7` | Disable/uncheck `ex-makeup` on non-makeup packages (`#4`), surface `cancelReason` clearly on booking views (`#10`), remove duplicate visitor `Đăng nhập` header link (`E5`), remove internal `G*` and `PA#3` labels (`E6`, combined with `U6`), reject protocol-relative `//` login redirects (`E7`), and verify hover/focus on `/admin/bookings` links (`F§7`) |

*(Note: `B7-pa6-stt8` and `A7-pa6-stt8` are document entry IDs in `brief.md` and `AI-LOG.md`, distinct from tracker code `STT 8`.)*

#### Prompt

Read the local project-links note, parent workspace docs, the tracking sheet, the team Google Doc, and the PA#6 polish backlog, then prepare a plan for PA#6 Task 8 (`STT 8`) before editing.

After plan approval, implement PR Polish 1 (Group A — pure frontend/CSS) on a new branch from `origin/main` (`6d3d274`) without changing `docs/api/`, `server/src/`, `server/db/`, `server/test/`, or Group C items, and leave optional Group B (`#9`, `E1`, `E2`) untouched because the sheet requires three-member agreement for a separate backend PR. Use `DUKStudio` instead of `GradStudio` in the updated login title and footer copy. Rebuild `client/dist/`, verify visually at `360px`, `768px`, and `1280px` with real before-and-after screenshots (including closed and open payment-method dropdown checks), run all four root gates (`format:check`, `lint`, `test:guard`, `npm test`), record the paired `brief.md` and `AI-LOG.md` (`## PA#6`) entries, open a pull request requesting review from Nguyễn Thanh Hạ Uyên (`nguyenthanhhauyen`) and Dương Thị Bích Diệp (`bicdiep`), and provide a before-and-after UI change table with the real screenshots.

#### Execution decisions

- Created an isolated worktree on branch `kien/pa6-task8-polish` from `origin/main` (`6d3d274`) so the existing root checkout stayed untouched.
- Confirmed from `server/src/db/catalog.js` that `GET /api/catalog` returns `features` (not `makeupMinutes` or `makeup_minutes`), so `#4` derives makeup availability from package `features` on the client without altering the API contract or backend.
- Confirmed from `origin/main` source and baseline browser captures that `D5` (single-card width on `/my-bookings`) and `D6` (white background and dark text on `.booking-select` and its options) were already resolved in PR #65; both are re-verified after the `D3` chevron update.
- Also mapped the raw header role badge in `client/src/components/Layout.jsx` (`{user.role}`) to Vietnamese alongside `LoginPage.jsx` and `SuperadminSettingsPage.jsx`, and translated `"Invalid payment return signature"` alongside the other English auth/admin/booking/payment error strings.
- Kept Group B (`#9`, `E1`, `E2`) and all Group C items out of scope, and kept the PA#6 polish backlog file outside Git.
- Kiên explicitly authorized committing the focused changes, pushing `kien/pa6-task8-polish`, and opening a PR requesting review from both `nguyenthanhhauyen` and `bicdiep` (without merging).

#### Checking instructions

- Confirm `git diff origin/main..HEAD -- server docs/api AGENTS.md HARNESS.md package.json .github .githooks tools` is empty and no `eslint-disable` comments are added.
- Run `npm --prefix client run build` and verify all four root gates exit `0`: `npm run format:check`, `npm run lint`, `npm run test:guard`, and `npm test` (208/208 tests pass, 0 skipped/todo/cancelled).
- Verify all Group A items visually in Chromium against the freshly seeded Express API (`:3001`) and Vite preview (`:4173`) at `360px`, `768px`, and `1280px` with zero horizontal overflow, comparing real before-and-after screenshots.
- Confirm `git diff --numstat pa4 -- AI-LOG.md` shows `0` deletions and that `brief.md` and `AI-LOG.md` entries follow the team format and reference `B7-pa6-stt8` / `A7-pa6-stt8`.

Related AI-log entry: `A7-pa6-stt8`.
Commit evidence: baseline brief commit on `kien/pa6-task8-polish` from `6d3d274`, followed by focused Group A frontend/CSS, `client/dist/`, and `AI-LOG.md` commits in the PR to `main`.

### B8-pa6-stt8-review — Address Uyên's PR #69 review findings

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #69 review | GitHub review `pullrequestreview-6569831829` by `nguyenthanhhauyen` | `CHANGES_REQUESTED` review covering the invalid `<select>` chevron regression, the real VNPay signature error strings, broader `U4` translation coverage, requesting `bicdiep`, recapturing 5 screenshots against real API data, and two minor consistency fixes (`ForbiddenPage.jsx`, `client/index.html`) |

#### Prompt

Verify the validity of Uyên's (`nguyenthanhhauyen`) review on PR #69 against the repository, fix every valid issue, push the updates requesting re-review, and explain clearly what was fixed and what remains open across the task scope, own findings, and remaining items, with real before-and-after screenshots.

#### Execution decisions

- Verified every review item against `server/src/routes/` and `client/src/` and confirmed all findings were valid.
- Fixed Must Fix #1 (`states.css`), Must Fix #2 (real `payments.js` signature/amount/transaction strings in `labels.js` + per-field translation in `PaymentResultPage.jsx`), Should Fix #3 (remaining `payments`, `uploads`, `jobs`, `bookings`, `conversations`, `schedule`, `gallery` messages + missing client call sites), reviewer #4 (added `bicdiep`), and both minor items (`ForbiddenPage.jsx`, `client/index.html`).
- Preserved `A7-pa6-stt8` intact and appended an explicit correction in `A8-pa6-stt8-review` disclosing that the earlier `16b-payment-result-error` capture used a mocked message (`"Invalid payment return signature"`) that the server never sends.
- Left rare Zod field-level validation strings such as `makeupArtistId is required` (observed live in `r1-clash-invalid-select-1280.png`) documented honestly as remaining unmapped strings instead of expanding scope further.

Related AI-log entry: `A8-pa6-stt8-review`.
Commit evidence: focused follow-up commits on `kien/pa6-task8-polish` in PR #69.

### B9-pa6-stt8-review2 — Address Uyên's second review on PR #69

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #69 review 2 | GitHub review `pullrequestreview-6570660308` by `nguyenthanhhauyen` | Second `CHANGES_REQUESTED` review covering `server/src/services/booking-state.js` `409` translations, `err.fields` translation in `ClashCheckPanel.jsx` and `BookingAdminForms.jsx`, correcting the `booking-state.js:84` statement in `A8-pa6-stt8-review`, and formatting the pending-payment `409` timestamp |

#### Prompt

Address Uyên's second review on PR #69 (`pullrequestreview-6570660308`), rebuild `client/dist/`, add before-and-after screenshots for items 1 and 2 (and the minor timestamp polish), append a new correction entry in `AI-LOG.md` without editing `A8-pa6-stt8-review`, keep the active log entry aligned with both what was done and what remains open, push forward, and state clearly in the PR #69 reply message what has been done and what has not been done while requesting re-review.

#### Execution decisions

- Mapped all reachable `server/src/services/booking-state.js` `409`/`404` messages and all `server/src/services/clash.js` field strings in `client/src/utils/labels.js`.
- Translated `err.fields` entries in both `ClashCheckPanel.jsx` (`handleCheck`, `handlePropose`) and `BookingAdminForms.jsx` (`splitFields`, `final-link`).
- Reused `formatDateTime()` from `client/src/utils/format.js` inside `translateApiError()` for pending-payment `409` timestamps.
- Preserved `A8-pa6-stt8-review` verbatim and recorded the `booking-state.js:84` correction, the CI result on `1fe9c78`, and the explicit done vs not-done breakdown in `A9-pa6-stt8-review2`.

Related AI-log entry: `A9-pa6-stt8-review2`.
Commit evidence: `bb99000`, `6ef4e87`, `1fe9c78`, and the follow-up log-only update on `kien/pa6-task8-polish` in PR #69.

### B10-pa6-stt8-review3 — Address Diệp's review on PR #69 (`U4` full sweep and honesty corrections)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: not recorded.

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #69 review 3 | GitHub review `PRR_kwDOVkqwRc8AAAABh7F6Sg` by `bicdiep` | `CHANGES_REQUESTED` review covering the remaining English API/field error mappings in `client/src/utils/labels.js`, five client `err.fields`/`err.message` call sites, append-only honesty corrections for `A9` and `AI-LOG.md:4695`, commit bodies without rewriting history, and the optional `client/index.html` meta description trim |

#### Prompt

Address Diệp's (`bicdiep`) review on PR #69 (`PRR_kwDOVkqwRc8AAAABh7F6Sg`), push forward without amending or force-pushing, include descriptive English commit bodies explaining why on each new commit, append new `brief.md` and `AI-LOG.md` entries while leaving `A7-pa6-stt8`, `A8-pa6-stt8-review`, and `A9-pa6-stt8-review2` verbatim, rebuild `client/dist/`, verify CI `gates` is green, post a detailed summary of everything fixed, and request re-review.

#### Execution decisions

- Completed the remaining English API and validation field mappings in `client/src/utils/labels.js` from `server/src/services/clash.js`, `routes/bookings.js`, `routes/conversations.js`, `routes/payments.js`, `routes/gallery.js`, `routes/jobs.js`, `routes/admin.js`, `routes/auth.js`, `middleware/error.js`, and `app.js`, while leaving Vietnamese clash explanations untouched.
- Wrapped the five remaining client call sites (`SuperadminSettingsPage.jsx`, `CustomerChatPage.jsx`, `AdminConversationDetailPage.jsx`, `LoginPage.jsx`, `HomePage.jsx`) with `translateApiError()`; kept `client/src/context/AuthContext.jsx` untouched.
- Applied the optional meta description nit in `client/index.html` (`"DUKStudio — Dịch vụ chụp ảnh tốt nghiệp, kỷ yếu và chân dung."`).
- Kept `server/`, `docs/api/`, `server/test/`, `AGENTS.md`, `HARNESS.md`, Group B (`#9`, `E1`, `E2`), and Group C untouched; left `8ffc978` unamended and kept `A7`, `A8`, and `A9` verbatim.

Related AI-log entry: `A10-pa6-stt8-review3`.
Commit evidence: focused follow-up commits on `kien/pa6-task8-polish` after `8ffc978` in PR #69.

### B11-pa6-pr1-fe-polish — Safe FE/copy/CSS polish after PR #69 live QA (PR 1 of 2)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: not recorded.

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| STT 8 — PR 1 | PA#6 tracker row 10 split plan (`63e2e48`) | Low-risk FE/copy/CSS polish discovered during the live F1–F11 QA run on merged `63e2e48` (favicon `404`, `/staff/jobs` date format, `"phòng Phòng"` duplicate word, `"nhắc lịch tự động"` copy, desktop sticky admin chat column, header avatar status dot) |

#### Prompt

Complete the safe frontend/copy/CSS polish items from the two-PR split plan on a new branch from `63e2e48` without touching `server/`, `docs/api/`, `server/test/`, `AGENTS.md`, `HARNESS.md`, or CI. Rebuild `client/dist/`, verify with the full live F1–F11 demo walkthrough and root quality gates before opening the PR, and record paired `brief.md` / `AI-LOG.md` entries.

#### Execution decisions

- Split the post-`63e2e48` work into two stacked, conflict-free PRs: PR 1 (`kien/pa6-pr1-fe-polish` → `main`, pure FE/copy/CSS) and PR 2 (`kien/pa6-pr2-groupb-jobs` stacked on PR 1, Group B `E1`/`#9`/`E2` with new server tests) because both PRs touch `StaffJobsPage.jsx`, `labels.js`, `client/dist/`, `brief.md`, and `AI-LOG.md`.
- Kept `server/`, `docs/api/`, `server/test/`, and all 208 existing server tests untouched in PR 1.
- Reused the already-cached `/assets/logo.svg` for the favicon so zero new assets are loaded.

Related AI-log entry: `A11-pa6-pr1-fe-polish`.
Commit evidence: baseline brief commit followed by focused FE/copy/CSS, `client/dist/`, and `AI-LOG.md` commits on `kien/pa6-pr1-fe-polish`.

### B12-pa6-pr2-groupb-jobs — Guard staff job updates and preview uploads (Group B: `E1`, `#9`, `E2`; PR 2 of 2)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: not recorded.

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| STT 8 — PR 2 | PA#6 tracker row 10 split plan (team polish backlog, Group B) | Backend + Staff UI guards for `E1` (block preview uploads on make-up jobs), `#9` (block reverting job status or uploading previews after 70% remaining balance is paid), and `E2` (block job status changes or preview uploads after booking reaches `Hoàn thành` or `Đã hủy`, while keeping completed jobs visible read-only) |

#### Prompt

Implement the Group B (`E1`, `#9`, `E2`) backend and Staff UI guards as a second PR stacked cleanly on PR 1 (`kien/pa6-pr1-fe-polish`) to avoid merge conflicts. Document the `409 Conflict` contract clarifications in `docs/api/08-jobs.md` first, write new red-to-green server tests without editing or weakening any of the 208 existing tests, keep `GET /api/staff/jobs` payload shape unchanged for backward compatibility, rebuild `client/dist/`, pass all gates and the live F1–F11 demo walkthrough before opening the PR, and record paired `brief.md` / `AI-LOG.md` entries.

#### Execution decisions

- Stacked `kien/pa6-pr2-groupb-jobs` on top of `kien/pa6-pr1-fe-polish` because both PRs touch `StaffJobsPage.jsx`, `labels.js`, `client/dist/`, `brief.md`, and `AI-LOG.md`.
- Kept `GET /api/staff/jobs` response fields unchanged (`staff-jobs.test.js` asserts `deepEqual` on job rows) and kept `Hoàn thành` jobs visible read-only; server `PATCH` and upload endpoints enforce `409 Conflict` authoritatively.
- Used the existing `payments_one_paid_per_kind` partial unique index (no `schema.sql` change) and rejected invalid uploads in `loadJob` before `multer` buffers or writes to disk.
- Added new test file `server/test/staff-job-guards.test.js` only; zero edits to existing test files.

Related AI-log entry: `A12-pa6-pr2-groupb-jobs`.
Commit evidence: baseline brief commit, `docs(api)` commit, red test commit, implementation commit, `client/dist/` rebuild, and `AI-LOG.md` commit on `kien/pa6-pr2-groupb-jobs`.

### B11b-pa6-pr1-examiner — Examiner-style copy audit on PR #70 (`MyBookingsPage.jsx`)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: not recorded.

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #70 audit | `kien/pa6-pr1-fe-polish` → `main` (https://github.com/tkien-ngdinh/DUKStudio/pull/70) | Follow-up examiner-style walkthrough checking remaining copy/runtime issues on PR #70 before team review |

#### Prompt

Inspect PR #70 and PR #71 from an examiner's perspective during a live demo walkthrough, verify the main flows end-to-end against the real backend, and fix any remaining subtle defects cleanly before handing both PRs off for Uyên (`nguyenthanhhauyen`) to review.

#### Execution decisions

- Removed `"tự động"` and hardcoded `"24 giờ"` from the reminders subtitle and empty state in `client/src/pages/MyBookingsPage.jsx` so the UI stays consistent with manual `npm run reminders` and dynamic `reminderHoursBefore`.
- Left `SuperadminSettingsPage.jsx:671` (`"mặc định 24 giờ"`) unchanged because it accurately states the default.
- Kept `server/`, `docs/api/`, `server/test/`, `AGENTS.md`, `HARNESS.md`, and CI untouched on PR #70.

Related AI-log entry: `A11b-pa6-pr1-examiner`.
Commit evidence: `e5a48d8`, `804a9ad`, and `5f53060` on `kien/pa6-pr1-fe-polish` (PR #70, CI runs `52940858919` and `52940868294` green, `208/208` tests).

### B12b-pa6-pr2-examiner — Examiner-style concurrency and copy hardening on PR #71

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: not recorded.

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| PR #71 audit | `kien/pa6-pr2-groupb-jobs` → `kien/pa6-pr1-fe-polish` (https://github.com/tkien-ngdinh/DUKStudio/pull/71) | Follow-up examiner-style audit hardening concurrent `#9`/`E2` locks and aligning make-up card copy on PR #71 |

#### Prompt

Re-audit PR #71 alongside PR #70 as an examiner observing a live demo, harden any concurrency or UI-consistency gaps discovered during the audit without modifying existing tests or rewriting branch history, rebuild `client/dist/`, verify green checks, and prepare both PRs for review.

#### Execution decisions

- Merged PR #70 (`5f53060`) forward into `kien/pa6-pr2-groupb-jobs` without rebasing or force-pushing, keeping `A11b-pa6-pr1-examiner` and `A12-pa6-pr2-groupb-jobs` verbatim.
- Locked `bookings` (`FOR UPDATE`) before `staff_jobs` (`FOR UPDATE`) in `server/src/routes/jobs.js` to match `payments.js` lock ordering and close the concurrent `#9`/`E2` race window.
- Reused `assertPreviewUploadAllowed(db, job)` both in `loadJob` (fast pre-`multer` rejection) and inside `savePreview`'s transaction under a `bookings` `FOR UPDATE` lock in `server/src/routes/uploads.js`.
- Hid `Ảnh xem trước: 0 ảnh` on non-`photographer` cards and clarified `StaffJobsPage.jsx` header/section copy so it no longer implies make-up staff upload previews.
- Note on off-repository QA tracking: a shared Google Doc summary of the live `63e2e48` QA findings and two-PR split plan was linked from the team `PA#6` tracking sheet (`STT 8`, status kept at `Đang feedback`). Attempting to insert interactive Google Docs checkboxes via the Docs CLI returned HTTP `403`, so that optional formatting enhancement remains unapplied.
- Follow-up after `bicdiep`'s approval comment on PR #71 (`8253234619`, PR #70 already merged into `main` at `125c778` and PR #71 retargeted to `main`): added the defensive `bookingLock.rows.length === 0` guard in `server/src/routes/jobs.js`, recorded the `6` vs `5` new `409` message count correction in `A12b-pa6-pr2-examiner` (leaving `A12` immutable), and updated the PR #71 description range.

Related AI-log entry: `A12b-pa6-pr2-examiner`.
Commit evidence: `5bdf9ca` (CI run `52941176839` green, `212/212` tests) plus the follow-up defensive-guard and `brief.md`/`AI-LOG.md` commits on `kien/pa6-pr2-groupb-jobs` (PR #71 → `main`).


### B13-pa6-stt10-video — Record, iterate, and publish the PA#6 main-flow backup video (`STT 10`)

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2026-12-31 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| `PA#6 STT 10` | Team `PA#6` tracking sheet, row 12 | Record and edit the backup main-flow video `24120195-24120243-24120247_main-flow.mp4` (`<= 4:00`) on the frozen post-`STT 8` commit (`7d3160d`), covering F1–F11 through the real backend |

#### Prompt

Read the project links, repository documentation, and the team's `PA#6` tracking sheet to locate Kiên's Task 10 (`STT 10`) deliverable. Propose a completion plan matching the 9-step main flow in the `PA#6` sheet before starting, then execute headless recording on the frozen demo commit (`7d3160d`) using the real Express backend, real VNPay sandbox (credentials loaded silently from local environment outside version control), and local Mailpit (`:1025` / `:8025`), without modifying repository source code or `origin/main` demo state.

Follow-up refinements during review:
1. Delete the first take and re-record with a clearly visible animated mouse cursor and slower, easier-to-follow pacing.
2. Delete the second take and re-record with visibly opening dropdown menus (mirroring real `<option>` lists because headless Chromium omits native OS `<select>` popups), real mouse-click navigation between in-app pages, and a synchronized live caption pill explaining each action as it happens.
3. Delete the third take and re-record with smooth `60 fps` `requestAnimationFrame` scrolling, short faded transition cards explaining every non-click switch (browser-profile / role changes, terminal dispatch, Mailpit inbox), real cursor-driven dropdown hover highlighting (no option highlighted blue before the cursor enters it), and plain-English captions free of internal rule codes.
4. After approving the fourth take (`3:57.7`), upload the final MP4 to Google Drive with *Anyone with the link — Viewer* access, record `brief.md` and `AI-LOG.md` entries in a new branch (`kien/pa6-stt10-video-log`), and open a pull request including the Drive video link.

#### Constraints and scope decisions

- Recorded from a detached clean worktree at frozen `origin/main` SHA `7d3160d17952ad97aca74875ca364b96d80ca033` (Merge PR #71, CI run `52963511293` green, `212/212` tests).
- Used an isolated disposable PostgreSQL 16 database seeded cleanly with zero initial bookings (so `GS-1024` is created live on screen), separate Playwright browser contexts per role on `http://localhost:4173` matching `VNP_RETURN_URL`, and `APP_NOW=2026-10-23T14:00` alongside real wall-clock payment deadlines (`paymentClock`).
- Zero edits to `client/`, `server/`, `docs/api/`, `server/test/`, `AGENTS.md`, `HARNESS.md`, or CI configuration. All temporary worktrees, runtime `.env`, disposable DB cluster, Mailpit binary, sample JPEGs, and raw clips were deleted after final export.
- Deliverable kept outside Git; uploaded MP4 link: https://drive.google.com/file/d/15O25XLR4wEk4Z571XmNktWdvAJIXtXYo/view?usp=drivesdk

#### Context caveat

- Three Classroom/procedure PDFs linked from earlier notes returned HTTP `404` on the connected Drive account; Task 10 requirements were cross-verified against the live `PA#6` tracking sheet (rows 1–42, including the 5-stage demo procedure and 9-step main-flow table), the polish backlog document, the `63e2e48` QA report document, local PA#6 notes, and `origin/main` (`7d3160d`).

Related AI-log entry: `A13-pa6-stt10-video`.
Commit evidence: docs-only branch `kien/pa6-stt10-video-log` branched from `origin/main` (`7d3160d`).


### B13b-pa6-stt10-video-review — Re-record v5 main-flow video addressing PR #72 review

Contributor: Nguyễn Đình Trung Kiên (24120195).
Date: 2027-01-01 ICT.
Tool: Antigravity.
Model: Gemini Helium (High).

#### Work identifiers

| Code | Source | Meaning |
| --- | --- | --- |
| `PA#6 STT 10` | Team `PA#6` tracking sheet, row 12 | Backup main-flow video `24120195-24120243-24120247_main-flow.mp4` (`<= 4:00`) recorded on frozen commit `7d3160d` |
| PR #72 review | https://github.com/tkien-ngdinh/DUKStudio/pull/72#issuecomment-8274532972 | Review feedback from Dương Thị Bích Diệp (`bicdiep`) on the v4 video |

#### Prompt

Address every review note from Diệp on PR #72 by re-recording and re-assembling `24120195-24120243-24120247_main-flow.mp4` on the frozen `7d3160d` build, keeping total duration within 4 minutes, then follow the same publishing workflow: replace the existing Google Drive video in place (preserving public viewer access), append paired `brief.md` and `AI-LOG.md` entries on `kien/pa6-stt10-video-log`, update PR #72, reply to the review comment, and update the `PA#6` tracking sheet notes.

#### Execution requirements and review items

1. Remove lag and blank white, solid-blue, and gray startup flash frames: merge the visitor catalog and customer sign-in into one continuous browser context (eliminating the duplicate `/` → `/login` navigation), log explicit start/reload paint markers, and run pixel-level flash scanning to drop unpainted startup, solid-white, solid-blue, auth-loader, and Mailpit `Loading messages` frames.
2. Relax transition pacing: extend all `SWITCH ACCOUNT` and inbox transition cards to roughly `1.9s–2.0s` with fade-in/out, and hold longer after the 70% payment locked-gallery screen and after reloading the final photo delivery link.
3. Align captions with visible content: scroll directly to `#anh-mau` (sample photos) and `#danh-gia` (customer reviews) on `/`, scroll the customer chat message list to the bottom after reload so Linh's saved message is visible, and scroll `#booking-price-title` (`Chi phí`) into view on `/admin/bookings/GS-1024` when quoting `1.800.000đ` / `540.000đ` / `1.260.000đ`.
4. Demonstrate a real Superadmin settings change (F11) with reload persistence so the outro matches all demonstrated features (`24` → `12` hours on `#settings-reminder-hours`, saved and reloaded).

#### Constraints

- Frozen demo build remains `7d3160d17952ad97aca74875ca364b96d80ca033` (Merge PR #71, CI run `52963511293` green, `212/212` tests). Zero edits to `client/`, `server/`, `docs/api/`, `server/test/`, `AGENTS.md`, `HARNESS.md`, or CI.
- `B13-pa6-stt10-video` and `A13-pa6-stt10-video` remain verbatim; append only `B13b` and `A13b`.
- Same Google Drive deliverable link updated in place: https://drive.google.com/file/d/15O25XLR4wEk4Z571XmNktWdvAJIXtXYo/view?usp=drivesdk

Related AI-log entry: `A13b-pa6-stt10-video-review`.
Commit evidence: docs-only follow-up commits on `kien/pa6-stt10-video-log` (PR #72 → `main`).
