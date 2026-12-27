# Self-assessment — PA#5

Submitted by:

- 24120195 — Nguyễn Đình Trung Kiên
- 24120243 — Nguyễn Thanh Hạ Uyên
- 24120247 — Dương Thị Bích Diệp

Total we claim: 89 / 100

| Criterion | Max | We claim | Evidence |
|---|---|---|---|
| 1. The rules file and how it changed | 15 | 14 | `AGENTS.md` (489 words: stack, shared gate commands, conventions, never list); 100 commits from PA#2 (`37988ec`) to PA#5 (`dca0815`); `HARNESS.md` section 4 timeline. Two rules trace to incidents: `c135b92` (W3C check, `AI-LOG.md` Entry 8) and `e90ac2b` (client auth recovery, PA#3 Entry 19). |
| 2. Gates that run and can fail | 25 | 22 | `npm run format:check`, `npm run lint`, `npm test` (`HARNESS.md` sections 2 and 3); `.github/workflows/ci.yml` runs the same commands on every push, plus a secret-file check (`d8bd85c`); green on `main` in run `52083356468` (`9858f65`). Red to green: CI run `51253176499` (formatter) to `51254457004` (`fbfcb39`); lint `d5ff7f2` to `d390aa1` (local only); tests `d234aae` to `15d35c6`; pre-commit hook blocks recorded in section 2. `checks/ci-runs.png` and `checks/gates-final.txt`. CI was added in PA#5, so every CI run is from this milestone; CI was not required in earlier milestones. |
| 3. Self-review: what the harness caught | 25 | 22 | `HARNESS.md` section 5: four incidents from PA#2 (`4b619fe`), PA#3 (`185a8be`, `697f42d`), PA#4 (`d234aae`, `15d35c6`) and PA#5 (`d390aa1`), plus one optional TDD case (`cf8f760`). The PA#5 lint errors were caught by an automated gate, on code written before that gate existed. |
| 4. `AI-LOG.md` for the whole project | 20 | 18 | `AI-LOG.md` has PA#2, `## PA#3`, `## PA#4` and `## PA#5` sections, with entries from all three members. Since tag `pa4`, lines were only added (`git diff --numstat pa4 -- AI-LOG.md` shows 0 deletions). |
| 5. Human gates | 10 | 9 | `HARNESS.md` section 6 (who ran each step, where it is recorded, limits); ruleset `main-protection` (ID `30588167`) blocks force-push and deletion and requires a pull request and green CI; never-list rule against real SMTP servers (`dca0815`); secret-file guard in the hook (`a86914d`) and in CI (`d8bd85c`); work not delegated matches `AI-LOG.md` PA#3 Entry 46, **Rejected**; `server/.env.example` has no active values (`5fe4e33`). |
| 6. Commit history of the harness | 5 | 4 | 98 of 100 `AGENTS.md` commits change only that file; `AI-LOG.md` commits change only the log, or the log and `brief.md`; gate changes have separate commits (`9b01f7d`, `2b0e7ee`, `5b3de85`, `9bcef69`, `a86914d`, `d8bd85c`). Many older messages have no body explaining why (see below). |

## What we did not manage

- **CI history covers one milestone.** The workflow was added in PA#5 (`5b3de85`), so
  `checks/ci-runs.png` has no run from PA#2, PA#3 or PA#4.
- **Commit messages without a reason.** All 59 PA#4 `AGENTS.md` commits, the 23 commits in
  `374f01c..b102d81`, and `57b2106` have a subject line only. We did not rewrite history.
- **Two checks went red only locally.** CI run `51253176499` stopped at the formatter, before lint.
  The secret-file check has no red CI run, because we never push dummy env or key files.
  `eslint.config.mjs` also does not cover `mock/` or `tools/`.
- **Human gates still have gaps** (`HARNESS.md` section 6): the ruleset requires no approving
  review; no code stops `npm run reminders` from using a real SMTP server; the server does not
  check that `VNP_URL` is the sandbox; the pre-commit hook can be skipped with `--no-verify`; the
  CI secret check runs after the push; neither secret check reads file contents.
- **The gate transcript names an earlier commit than `final`.** A transcript cannot be part of the
  commit it was run on; `checks/gates-final.txt` states which commit it checked.

## What we would do differently

Set up CI with the formatter check before the first feature commit, and require a commit body
that says why from the first milestone. Neither gap can be repaired now without rebuilding history.
