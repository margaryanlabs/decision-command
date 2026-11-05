# VETO ONE — Verified Work Ledger

**Purpose:** append only actions actually completed and outcomes actually observed. A planning commit, added test source, passed test, published preview and approved release are distinct facts.

## 2026-11-05 · Setup / owner-directed execution system

- **Source branch:** `feature/veto-one-precision-ui-v25-20261105`; draft PR #718.
- **Initial V28 application snapshot:** `488170ab7fd6171aaebc07f025bac9bf23f2ba21`.
- **Master plan:** `docs/charts-v28/VETO_ONE_MASTER_EXECUTION_PLAN.md` created in commit `aca1b0a83132d7325f1e027a58d2ec963ac9badf`.
- **Persistent queue:** `docs/charts-v28/VETO_ONE_WORK_QUEUE.json` created in commit `3f0285d4f2bad3749de48da923ae2da09c9c31f8`.
- **Verification performed:** GitHub branch/PR metadata checked; V28 preview creation failed in this conversation because Render workspace exceeded 25 services. The existing older V23 preview was not modified. Vercel previous HTTP 402 and GitHub Actions `startup_failure` remain unresolved infrastructure blockers.
- **Not verified:** current V28 React typecheck, unit/security suite, Chromium 5-width QA, physical Android and exact public review URL.
- **Next:** `QA-01` — inspect available isolated runtime; run or log explicit reasons why the deterministic build cannot run. Then tackle `QA-02`, `QA-03` and the first actual bug.
- **Release status:** NOT READY; production and main untouched.

## Required future entry template

```text
UTC / Asia-Tbilisi:
Task ID / gate:
Base SHA -> new SHA:
Files changed / draft PR:
Defect or hypothesis:
Change made:
Commands actually executed (command, exit code):
Screenshot / deployed URL / test evidence (exact ref):
What was NOT verified:
Security/data integrity assessment:
Blocker / next task:
```

If the action was only a docs/planning commit, explicitly label it accordingly.

## 2026-11-05 · QA-01 / actual runtime prerequisite probe

- **Observed shell:** `node --version` → `v22.16.0`; `npm --version` → `10.9.2`; `git --version` → `2.47.3`.
- **Observed checkout:** private repository not mounted in the isolated runtime; `/mnt/data` has no source checkout.
- **Actual Git reachability check:** `timeout 12s git -c credential.helper= -c core.askPass= ls-remote https://github.com/margaryanlabs/decision-command.git HEAD` → **exit 128**, `Could not resolve host: github.com`. No secret was requested or exposed.
- **Not executed:** `npm ci`, `tsc`, `test:auto-charts`, `test:charts-security`, `vite build`, Playwright. Their status remains **NOT VERIFIED**, not a failure/pass claim.
- **GitHub source read:** GitHub connector confirmed npm scripts and review Vite config from V28, but cannot materialize full private checkout into this execution shell automatically.
- **Durable follow-up:** work queue QA-01 marked PARTIAL_BLOCKED; `QA-LOCAL-REPO` blocker recorded. Continue source-level audit and fix evidence-backed defects if direct execution remains unavailable; use an authorized connected computer for full build tests when available.
- **Production, Render V23, Supabase, payment and real trading:** unchanged.

## 2026-11-05 15:47–16:00 UTC / 19:47–20:00 Tbilisi — DATA-01 source integrity

**Actual source baseline:** `2f834e7c482bb00e247f6d18e71e17db09e5782d` (PR #718 draft).  
**Changes:**
- `0ccfd4505aca7e9069f8a6bb2bf06ffab9257023` — `src/data/market/market-intelligence.ts`: reject malformed Hyperliquid volume values `null`, `""`, whitespace and non-string values. JavaScript `Number(null)`/`Number("")`/`Number([])` previously became `0`, incorrectly creating a valid-looking zero-volume candle. Preserve legitimate `"0"`.
- `db981929341051e958b50632278a3f67cfac721a` — `tests/charts-market-source.test.mjs`: malformed-volume regression inputs and valid-zero test.
- `52b6ed43dbd19b4705734706c0928c892af52c58` — `src/domain/chart-source-receipt.ts`: `READY` source badge now requires a valid last closed candle, local fetch time and current time with coherent ordering. Error/replay/loading precedence remains intact.
- `10721e46aba3f0ae7dc9135ac7cb0e242c361308` — `tests/veto-charts-v10.test.mjs`: missing/future/reversed timestamp receipt regressions and error/replay/loading priority.
- `200b7de8f8d94cf54b60ec92b229dae3770e46b9` — work queue updated, DATA-01 IN_PROGRESS.

**Executed verification (limited):**
- `node --test /mnt/data/veto-qa/candle-source-before.test.mjs`: **exit 1**, 1/2 pass (missing-volume bug reproduced).
- `node --test /mnt/data/veto-qa/candle-source-isolated.test.mjs`: **exit 0**, 2/2 pass.
- `node --test /mnt/data/veto-qa/chart-source-receipt-before.test.mjs`: **exit 1**, 0/1 pass (incorrect READY badge reproduced).
- `node --test /mnt/data/veto-qa/chart-source-receipt-isolated.test.mjs`: **exit 0**, 1/1 pass.
- These are **isolated manually transcribed copies of the affected logic**, NOT tests executed against the actual repository checkout. The added GitHub test sources are not yet executed. Full `npm ci`, `tsc`, auto-chart/security suites, browser/Android and exact V28 preview remain **UNVERIFIED**.

**Risk:** New guards fail closed on invalid provenance and reject malformed source volume; no valid exchange volume string `"0"` is rejected. The full TypeScript compile and integration effect remain unknown until the real checkout can run.  
**Production/old V23/Render/Vercel/Supabase/trading:** unchanged.  
**Next:** Continue DATA-01 with source polling and replay race analysis, then QA-02/03 on an authenticated execution environment. No release claim.
