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

## 2026-11-05 16:47–16:51 UTC / 20:47–20:51 Tbilisi — DATA-01 expired polling source

**Base SHA:** `3c786e6816c1661f64b502b64499ff1abf17a253`. **Draft PR:** #718, same review branch.

**Observed defect in actual code:** the terminal refreshed Hyperliquid `candleSnapshot` every 60 seconds but used only last *closed-candle* age to determine `READY`. If background throttling or stalled polling stopped successful refresh, a 4h candle could remain marked `CLOSED BARS VERIFIED` for up to two chart intervals (~8h) despite an old local fetch receipt. The source popover displayed the fetch age but did not invalidate the main badge or live analysis/scenarios.

**Code changes (real GitHub commits):**
- `30048bf0427ae14e5fd2f4e166fb846f3cefbb60` — `src/domain/chart-source-receipt.ts`: three-minute freshness boundary after missed 60s refresh windows; mark old READY receipts STALE, preserve error/loading/replay precedence.
- `d91b574ff44405f5ea280fbd18ea70c897f69a99` — `src/components/charts/veto-charts-experience.tsx`: suppress live READY intelligence/scenarios if the fetch receipt expires; Replay retains its historical snapshot semantics.
- `231bf106f1d488640b53dd8b18d57629ee4bf5a9` — `src/components/charts/veto-terminal-v18.tsx`: main quote verification label now comes from the source receipt state, not independently from analysis status; stale explanation includes missing successful refresh.
- `33ef657d6d56a1c7da933b4e8fd45a27eedaeb45` — `tests/veto-charts-v10.test.mjs`: regression cases for 180,000ms boundary, expiry, status precedence, and JSX integration contracts.
- `8cffbc186c300093d0efd6c51bd8007c7b41abe6` — receipt refinement: an old INSUFFICIENT analysis stays INSUFFICIENT rather than becoming falsely STALE.
- `d133eea755a38f875a6392507c4732531c8aa248` — matching insufficient-status regression test.

**Actually executed in isolated shell:**
- `git hash-object /mnt/data/veto-source-qa/chart-source-receipt.ts` → `f44826b0e093e94586e800d53d945707b0995e77`, **exact match** with the updated GitHub source blob SHA (this time the tested domain file is byte-identical to source).
- `node --experimental-strip-types --test /mnt/data/veto-source-qa/receipt.test.mjs` → **exit 0; 4/4 tests PASS**, covering exact freshness boundary, stale/error/loading/replay precedence, invalid timestamps and insufficient-state semantics.
- `node --check /mnt/data/veto-source-qa/receipt.test.mjs` → **exit 0**.
- Re-read four changed GitHub source files and confirmed the expected guards; the latest PR head at that check was `d133eea755a38f875a6392507c4732531c8aa248`.

**NOT executed / NOT verified:** full repository `npm ci`, TypeScript typecheck, `tests/veto-charts-v10.test.mjs` in its actual imported graph, security/auto-chart suites, Vite bundle, Chromium, Android, public V28 preview. Isolated source-domain success is not a release verdict.

**Risk and limitation:** three minutes is an explicit freshness policy based on 60s polling, not an exchange guarantee. Background tabs can show STALE until they refresh, intentionally fail-closed. Runtime JSX integration remains unverified.

**Production/main/Render V23/Vercel/Supabase/trading:** unchanged.

**Next:** continue DATA-01 with provider response/timeline and polling race analysis; unblock authenticated full checkout for QA-02/03; keep PR draft.

## 2026-11-05 17:42 UTC / 21:42 Tbilisi — DATA-01 candle identity and duration integrity

**Base PR head:** `cf532b7ec21b98b4590429a2a1055f1aa1cf98d3` (draft PR #718).

**Reproduced source defect:** `fetchCandles("BTC", "4h")` accepted a syntactically valid response containing `s:"ETH"`, `i:"1h"`, or missing asset/interval metadata. It also accepted a row with a one-hour `t/T` span while the request declared 4h. Such rows could be mislabelled or silently filtered downstream instead of failing the exchange receipt atomically.

**Provider contract:** Hyperliquid's `candleSnapshot` response contains `s` (asset), `i` (interval), `t` (open timestamp), and `T` (inclusive close timestamp), per the official Hyperliquid info endpoint documentation and SDK schema.

**Real GitHub code commits:**
- `9b1a461ec0ffd0a4490dfae628fc0d473240829a` — `src/data/market/market-intelligence.ts`: require exact `row.s === symbol` and `row.i === interval` for **every** candle, reject the entire payload on mismatch.
- `9cbda3543072511f8a0196298219f069903004bb` — `tests/charts-market-source.test.mjs`: update sample with provider identity and add wrong/missing/mixed symbol/interval regressions plus healthy recovery.
- `44aa2d8a7a51a0eb71529c6d31a9a06c2778f57e` — market parser: require safe integer timestamps and exactly `T - t === intervalMs - 1`; malformed mixed duration is rejected before analysis.
- `09717cdd1efb8fbd32deee07cbf56bf0f52b6e77` — test: wrong candle span, inclusive/exclusive boundary, fractional timestamps, mixed valid+bad response, recovery.

**Actually executed verification in GitHub connector's JavaScript V8 environment:**
- Fetched exact **old** `src/data/market/market-intelligence.ts` blob `d26dde88466a97c6b2532fb5c83b8d47e2944af6` and exact **new** blob `e62cbed98cb3e7a4bb1932a6cd4e97f3ddd1bf77`.
- Extracted `fetchCandles` function text from each source, stripped only TypeScript annotations/generic type parameters for direct JavaScript evaluation; injected deterministic `postInfo` response and `Date.now`. Tested 10 invalid payloads (wrong/missing/mixed symbol or interval, wrong duration, inclusive-end mismatch, fractional time, mixed bad+good) and 1 valid recovery.
- **Old:** 1/11 expected outcomes; all 10 malformed cases were incorrectly accepted. **New:** 11/11 expected outcomes.
- Parsed the exact new repository test file blob `b693cbacdc30787b298e74082480e19ed762f994` with `new Function` after removing static imports; **syntax parse passed**. This is not execution of the Node test module.
- No HTTP request was made to the exchange during the test; no live market price was asserted.

**NOT executed:** full repository `npm ci`, TypeScript, actual `tests/charts-market-source.test.mjs` in Node, complete auto-chart/security tests, Vite, Chromium, Android or V28 public preview. These gates remain unverified.

**Risk/compatibility:** strict `s/i` and inclusive end-time validation intentionally fail closed on malformed responses. The official provider schema includes those fields; runtime integration must still be tested before release. Existing V23 preview, production, main, databases, billing, trading and secrets untouched.

**Next:** audit source request-time bounds and cross-market fetch cancellation; run QA-02/QA-03 in a real authenticated checkout when possible.
