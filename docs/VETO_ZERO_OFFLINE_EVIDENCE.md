# VETO ZERO — offline prospective evidence ledger (research only)

**Scope:** local standard-library SQLite research journal. No Supabase, Railway, ClickHouse, exchange credentials, orders, paid AI, or production writes. This is **not** a replacement for old historical VETO databases.

## Why this exists

VETO already has research protocols and DB-clock prospective records. When hosting is paused, research can still run locally without inventing a live feed. The ledger separates a probability **recorded before a future outcome** from an event label **recorded after that window**. It freezes a simple comparison baseline, event-definition text, data-as-of timestamp, model version, and optional SHA-256 of *locally preserved input bytes*. Brier loss is reported descriptively for the resolved subset only.

The current CLI records **manual inputs**, not model-generated predictions or exchange quotes. No example result should be used as market evidence. Protocol is `veto-zero-prospective-local-v1`; BTC/ETH/SOL only; binary event target only.

## Quick start

From the repository root, using Python 3.12+:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite init
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite report
PYTHONPATH=services/veto_intelligence python3 -m unittest discover -s services/veto_intelligence/tests -p test_offline_evidence_ledger.py -v
```

Before a **genuine future event**, record a forecast using timestamps and probabilities from a separately validated model. Do **not** use hindsight or historical timestamps to simulate future observation. Fill the following placeholders with actual values:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger \
  --db .veto-zero/evidence.sqlite forecast \
  --id live-btc-001 --symbol BTC \
  --asof <last-observed-UTC-ISO> --target <future-outcome-UTC-ISO> \
  --probability 0.25 --baseline 0.12 --model risk-v1 \
  --source <local-source-reference> \
  --event-definition '<frozen-binary-event-rule>'
```

After the outcome window, record its observed label (`0` or `1`) using a dated source, then generate report and verify chain:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger \
  --db .veto-zero/evidence.sqlite settle \
  --id live-btc-001 --event 1 --observed-at <outcome-observation-UTC-ISO> \
  --source <outcome-source-reference>
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite verify
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --db .veto-zero/evidence.sqlite report
```

Optional: provide `--source-sha256` when **actual preserved input data** were hashed. Never invent a fingerprint.

## Scientific and security boundaries

- Forecasts require `target > local record timestamp` and `data as-of <= local record timestamp`. Outcomes require `observed_at >= target` and cannot be entered in advance by the CLI. Event definitions and baseline probabilities are frozen with the forecast.
- The SQLite triggers reject accidental edit and deletion. The SHA-256 hash chain detects ordinary content modifications, but a privileged person can rebuild the local database and hashes, alter the system clock, or forge source references. **No independent timestamp attestation, exchange attestation, or tamper-proof guarantee exists.** Independent receipts and external source verification are future work.
- Comparisons include only resolved forecasts; outstanding outcomes and survivorship/selection bias must be reported. Do not make scientific claims without full observation coverage, preregistration, long forward evaluation, uncertainty and replication.
- The `report` command does not imply validated alpha, trading profitability, recommendations, or trade authorization. No exchange or wallet integration is included.
- Local research files under `.veto-zero/` must remain out of Git; back them up separately and protect source datasets when appropriate.

## Release/test gates

Targeted offline tests are deterministic and have no network or paid dependencies. Full project CI, browser QA and production health are still separate gates. Do not merge merely because this module's tests pass.

## Phase 2 — VETO calculates a risk probability from hourly candles

This module uses a **new E2A-style** four-feature ridge logistic classifier trained on local, historical Binance-format closed 1-hour candles. It replicates the E2A *feature definitions and training recipe* rather than claiming to reuse E2A's original fitted weights. It is not E2A's published AUC, a proven edge, directional advice or a trading strategy.

All commands run locally on Python 3.12+ with only the standard library.

### 1. Fetch a source snapshot with zero credentials

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_candle_snapshot --out-dir .veto-zero/sources --limit 1000
```

This makes BTCUSDT.json, ETHUSDT.json, SOLUSDT.json from the **fixed public** Binance USD-M `/fapi/v1/klines` endpoint. The code rejects incomplete/gapped/malformed candles and strips the one forming current hourly candle when present. It may fail if the public API is blocked, rate-limited, unavailable or offers insufficient history; it never invents fallback prices. Data-provenance is local/unattested. It refuses to overwrite existing snapshot files: choose a **new output directory** for every refresh. Free API usage may still be subject to provider rate limits and terms.

### 2. Train an immutable-model-file candidate

For the exact UTC hour that just closed (on Unix/bash):

```sh
CUTOFF="$(date -u +%Y-%m-%dT%H:00:00Z)"
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_risk_forecaster train \
  --input-dir .veto-zero/sources --cutoff "$CUTOFF" \
  --model-out .veto-zero/model-v1.json
```

On other shells, manually supply the matching completed UTC hour in `--cutoff`. The model only uses candles whose closing times are at or before the cutoff, with next-hour training labels known by that cutoff. The training base-rate comparison is **a weak constant baseline**, not a comprehensive benchmark. Model file records source-file SHA256, training ranges, scale, coefficients and its own checksum. The hash does not independently attest source authenticity.

### 3. Register a genuinely future-looking BTC/ETH/SOL forecast

Initialize your ledger first as above. Use the freshly saved `BTCUSDT.json` file (or ETH/SOL counterpart). The saved last hourly candle must be closed and **less than an hour old**, and the next-hour target must not have elapsed.

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_risk_forecaster predict \
  --model .veto-zero/model-v1.json --candles .veto-zero/sources/BTCUSDT.json \
  --symbol BTC --db .veto-zero/evidence.sqlite --id btc-prospective-0001
```

The program itself computes `probability`, freezes the training base-rate `baseline`, binds source archive SHA256 and model fingerprint, and writes the result through **the existing VETO ZERO append-only forecast function**. It rejects stale, future, incomplete and invalid market files. No orders and no automatic event settlement. After the next hour closes, review independent source evidence and register the correct binary label using the ledger's `settle` command. Repeat with new source files and unique IDs.

**Known limitations:** no long-term forward metrics yet, no risk calibration proof, no independent timestamp/candle attestation, no backtesting claims from these local runs, no paper account or broker interface. Existing E2A research was exploratory. Please do not interpret a lower local Brier score on a few observations as an established profit opportunity.

### Tests

```sh
PYTHONPATH=services/veto_intelligence python3 -m unittest discover -s services/veto_intelligence/tests -p 'test_offline_*.py' -v
```

Sixteen deterministic tests for source validation, no-lookahead training, model/clock validity and the ledger bridge were run locally using **synthetic** source fixtures and passed. Actual Binance network access, full GitHub CI and production deployment were **not** tested; the repository's GitHub Actions runner has reported `startup_failure`. The earlier nine standalone ledger tests are separate.

### 4. Automatically resolve the binary event from a later saved candle snapshot

After the next 1-hour candle has **fully closed**, save a NEW folder (never overwrite the original forecast source):

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_candle_snapshot \
  --out-dir .veto-zero/sources-next --limit 1000
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_risk_settlement \
  --db .veto-zero/evidence.sqlite --id btc-prospective-0001 \
  --before .veto-zero/sources/BTCUSDT.json \
  --after .veto-zero/sources-next/BTCUSDT.json
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger \
  --db .veto-zero/evidence.sqlite report
```

The settlement module checks the original **entire source-file SHA256** against the frozen forecast receipt; verifies the same closed previous bar is present unchanged in the new snapshot; checks next candle time/price and the original fixed risk-event rule; and then records a 0/1 outcome through the existing append-only ledger. This is **derived from locally saved public-format candles**, not independently exchange-certified. It does not auto-run in the background or place trades. Duplicate outcomes are rejected by the ledger.

The snapshot refresh must still contain the old closing candle; do not wait until a rolling 1000-bar archive no longer overlaps the original. A second downloaded archive is an external input and may fail if the provider is blocked. Unsettled predictions remain explicitly counted; they are **not** silently declared successful.

### Verified local scope

The risk/source/settlement components have **22 deterministic passing offline tests** using synthetic fixtures and a mocked ledger adapter in bridge tests. The original ledger has its own separate nine tests. The code was not validated against a running production database, live market API, full CI or device UI. GitHub PR remains draft.

## Phase 3 — retrospective model falsification against stronger baseline

`offline_risk_evaluation.py` evaluates the *existing* E2A-style four-feature model from Phase 2 against two baseline forecasts:

- A constant rate frozen from **training outcomes only**.
- An additional **range-only logistic classifier** fitted on training with the same fixed gradient-descent and regularization recipe. This is the stronger, essential volatility-clustering control identified in historical E2A research.

The evaluation uses aligned BTC/ETH/SOL **closed hourly** archives with at least 600 bars each. It fails closed on unaligned clocks, stale/corrupted source shapes, inadequate history and impossible training classes. The strictly chronological split is **60% train, 20% validation, 20% test**. A one-hour boundary purge prevents labels that touch another phase. Only the training-prefix candle bytes are submitted to the four-feature trainer, so changing later holdout data cannot refit the model. The risk-selection threshold comes from **validation predictions only**. The test set measures held-out Brier, log-loss, ROC AUC, calibration-bin counts, asset-level metrics, false alerts and missing events. A joint timestamp-clustered **24-hour circular block bootstrap** supplies a descriptive, not confirmatory, uncertainty interval for four-feature **minus range-only Brier**. Lower is better.

Using a **new snapshot directory** containing 600+ contiguous historical hours per asset:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_risk_evaluation \
  --input-dir .veto-zero/sources --out .veto-zero/evaluation-v1.json --bootstrap-draws 300
```

The output is a JSON evidence receipt with dataset SHA256, model SHA256, source windows, split counts, per-asset scores, selectivity, descriptive uncertainty and explicit `validated_alpha:false`. It **will not overwrite** a prior report file. To reproduce, preserve all three original raw input JSON files and the script revision.

**Interpretation:** This is a *retrospective check on available historical data*, not proof of independently validated forecasting, not a prospective study, and not a capital-deployment strategy. Even if the four-feature model beats the range-only control within one dataset, an additional independent period, independent venues, predeclared evaluation protocol, prospective future forecasts, full calibration and cost-aware decision measurements are required before a scientific or trading superiority claim.

**Test scope:** 8 additional deterministic tests were run locally with synthetic source archives, including the crucial invariant that **changing future holdout candles does not change the frozen fitted model**. All previous 31 offline tests remain passing, giving **39/39 local offline tests** for VETO ZERO. GitHub Actions still needs independent repair and re-run.


## Phase 4 — actually frozen Binance snapshot and reproducible Python benchmark

An immutable **source snapshot** has now been recorded on this research branch in:

\`research/veto_zero/frozen_sources/2026-11-01T100000Z/\`

- \`BTCUSDT.json\`, \`ETHUSDT.json\`, \`SOLUSDT.json\`: each **798 source-recorded, closed, one-hour Binance USD-M futures candles**, first open 2026-09-29 04:00 UTC, last close 2026-11-01 10:00 UTC.
- \`manifest.json\`: exact file byte lengths, SHA-256 of all three saved JSON files, source endpoint, cutoff, timestamps and explicit \`NONE_PUBLIC_API_UNATTESTED\` provenance.
- The data originated from the **read-only connected Binance** public market-data tool. The exchange has not signed the files. These observations concern the real market but are not an independent venue replication.
- The separate local JS retrospective diagnostic reported earlier in the PR has **not** been replaced with a run of the Python engine on this newly archived dataset.

On a local clone of this GitHub branch (no API keys, no database, no network required once cloned), run the **exact Python evaluator**:

\`\`\`sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_reproduce \
  --archive-dir research/veto_zero/frozen_sources/2026-11-01T100000Z \
  --out .veto-zero/frozen-evaluation-20261101.json \
  --bootstrap-draws 300
\`\`\`

What happens:

1. \`offline_reproduce.frozen_source_check\` verifies the manifest's protocol and restrictive research flags, all three saved file **SHA-256 and byte lengths**, row counts, true UTC first/last candle boundaries and exact cross-asset clock alignment.
2. Only if those checks pass, it runs the **repository's own** \`offline_risk_evaluation.evaluate\`: 60/20/20 temporal holdout, frozen training-prefix fit, constant and range-only controls, per-asset scores, held-out calibration bins and synchronized 24h-block descriptive uncertainty.
3. It compares the evaluator's own input SHA256 hashes to the frozen source hashes and generates a new local JSON research report using exclusive creation (no replacement of a previous report).

**Verification available in the present development session:** 45/45 deterministic offline tests passed, including six new frozen-manifest tests; the new Python reproducer actually ran against a *synthetic* frozen archive inside the test suite. Source and test files were independently matched to the exact pushed Git blobs. **The actual real-archive Python report has not yet been executed and must not be represented as validated.** GitHub Actions is still failing before runner allocation.

This archive documents what the public provider returned at the time of capture; hash matching detects accidental alterations, not privileged rewriting or economic truth. The short retrospective results are not prospective evidence, scientific validation, a trade signal or independently replicated alpha.

## Phase 5 — four expanding, **disjoint** walk-forward test periods

A single 60/20/20 chronological holdout may accidentally land in one unusually favourable regime. The new `offline_walk_forward.py` runs four successive **96-hour test windows** with a fresh four-factor fit and independent range-only baseline trained on an increasingly long **strict past prefix** before each window. The test windows do not overlap, and no outcome label from one fold's own test window is allowed into that fold's fit. Later folds naturally train on periods that earlier folds tested; this is normal walk-forward chronology, **not independent multi-venue replication**.

The four-window layout requires **at least 700 contiguous hourly candles per asset** (798 archived BTC/ETH/SOL bars satisfy the requirement). It holds the model configuration and test lengths fixed, refuses unmatched source calendars and future/unclosed bars, and returns every fold's BTC/ETH/SOL Brier scores, pooled descriptive metrics, differences vs range-only, model hashes, training timestamps, provenance and explicit NO_ALPHA status. This is not an optimization or trading simulation.

Once the historical archive has been obtained from the PR:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_walk_forward \
  --input-dir research/veto_zero/frozen_sources/2026-11-01T100000Z \
  --out .veto-zero/walkforward-4fold-20261101.json
```

**Falsification rule:** review how many of the four windows show lower Brier than the range-only baseline; if results flip across windows, do not describe the model as consistently superior, even if the pooled average looks better. **Four successful windows still would not prove alpha**: all share the same venue, similar economic regime and correlated assets, with no independent preregistration, longer stress periods or prospective trading economics.

**Validation:** six walk-forward unit tests passed locally on synthetic OHLCV data, including a changed future-holdout invariant and all temporal/nonoverlap checks. The combined VETO ZERO set now has **51/51 locally passed offline tests**. GitHub Actions/full production CI remain blocked by runner startup failures. Python walk-forward on the real archived source is still pending, so no outcome numbers are asserted here.

## Phase 5: additional diagnostic on the frozen REAL Binance archive

A separate **in-memory JavaScript implementation** of the four expanding 96-hour folds was applied directly to the exact committed GitHub candle blobs (identified by their immutable Git blob SHAs). Its source-referenced, machine-readable diagnostic result is committed at:

`research/veto_zero/frozen_sources/2026-11-01T100000Z/walkforward_js_crosscheck.json`

Observed pooled **1,152 held-out hourly asset observations**, including **154** next-hour large-move events. Brier scores (lower is better): training-climatology constant **0.11580247**, range-only **0.10772304**, four-feature **0.10768946**. The four-factor minus range-only Brier is **-0.00003358**, effectively negligible in practical terms. Four-factor improved on range-only in **only two of four** chronological folds: per-fold delta **+0.003159**, **-0.000171**, **+0.000005**, **-0.003127** (positive values mean VETO is worse). Thus there is **NO supported claim of stable superiority** across these folds, despite the favourable single-holdout diagnostic previously reported. The right scientific outcome is to refrain from celebrating a likely noisy advantage.

**Methods/limits:** This is a separately written JS calculation, not an executed Python `offline_walk_forward.py` real-source run. The same source bytes are now frozen in GitHub, but exact parity with the Python code remains to be run and reviewed. The JS diagnostic script itself is not presently published as an independent executable, so the accompanying JSON is a traceable diagnostic rather than an independently verified reproducible research result. All four folds use one correlated-asset Binance futures sample of ~33 days; there was no pre-registration of hypotheses or external replication. The observed differences do not provide statistical, economic or scientific proof of new predictive ability. No live trade, order, fee-adjusted strategy or real customer metric was evaluated.

**Decision:** keep the feature under `RESEARCH_ONLY`; the next step is repeatable Python execution from frozen source files followed by longer, independently held-out periods and stronger risk baselines.

## Phase 6 — evidence governance: a stronger historical result must not unlock trading

The system now includes \`offline_research_gate.py\` to **prevent promotion of research claims based solely on attractive retrospective statistics**. It inspects the existing independently authored JS 4-fold cross-check JSON and:

- Requires precisely four 96-hour, **non-overlapping UTC** test windows, full BTC/ETH/SOL coverage, and 288 sample rows per fold.
- Independently recomputes fold-to-pooled Brier arithmetic and the number of better-than-range folds, using the supplied per-asset results. Rejects inconsistent scores, labels, missing metrics, non-finite numbers, non-UTC clock records and fabricated reporting flags.
- With the archived source directory supplied, first calls \`frozen_source_check\` for SHA256 manifest integrity, verifies raw **Git blob SHA-1** against diagnostic source refs, checks row counts and **ensures every test window lies inside the originally frozen market archive**.
- Refuses model promotion/trading access even if all four historical folds outperform the range-only model. A better retrospective Brier is never independent forward market replication.
- Returns an auditable report with \`model_promotion_allowed:false\`, \`trading_admission:"DENIED"\` and explicit source verification level.

Run on a local clone of this PR (Python 3.12+, standard library only):

\`\`\`sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_research_gate \
  --diagnostic research/veto_zero/frozen_sources/2026-11-01T100000Z/walkforward_js_crosscheck.json \
  --archive-dir research/veto_zero/frozen_sources/2026-11-01T100000Z \
  --out .veto-zero/research-governance-20261101.json
\`\`\`

The lightweight, independent JS arithmetic-and-Git-ref review of the archived report is separately saved as \`research/veto_zero/frozen_sources/2026-11-01T100000Z/research_integrity_review.json\`. It found no internal arithmetic or source-ref discrepancy: **1,152 hourly asset observations, 154 large-move labels, four-factor Brier 0.10768946 versus range-only 0.10772304, and only 2/4 fold wins**. Its verdict is **no stable incremental edge demonstrated**, not a validated market discovery.

**Testing:** Eight original governance tests plus an additional frozen-archive clock-boundary regression, combined **61/61 local Python offline tests passing**, including existing previous tests; corresponding Git source and test blob SHA checked against local files. Running \`offline_research_gate.py\` against the **actual real Binance archive in Python** has not been completed in this development environment, which lacks direct access to private-GitHub archive bytes. Local test fixtures are synthetic. This is not evidence of future alpha or execution ability.

**Remaining scientific gates:** run the exact Python real-archive reproduction; add longer disjoint holdouts across distinct regimes/venues and strong volatility baselines; register and timestamp genuinely prospective predictions; accumulate sufficient mature outcomes; independently audit model quality and decision benefit. GitHub Actions runner remains broken with \`startup_failure\` and needs repair before merge/deploy.


## Phase 7 — verified candle-close clock semantics, end-to-end integration and reproducibility

The Python evaluation code uses **two different timestamp representations** and they must not be confused:

- `offline_walk_forward.py` builds `timeline` from **candle opening timestamps** (`open_ms`). Its `test_first_asof_utc` must therefore use `open_ms + 1 hour`. This has been corrected.
- `offline_risk_evaluation.py` builds `times` from **already-closed timestamps** (`closed_ms`). These values must be passed through **without** adding another hour. An earlier attempted correction mistakenly added an extra hour; a newly run exact-time regression test caught it. The double shift has been reverted, and a comment prevents recurrence.
- The scientific metric values were not intentionally adjusted by the timestamp fix. A full real-source Python run remains necessary before certifying empirical output.

**Local validation:** 65/65 VETO ZERO offline Python tests passed with Python 3.13, including two exact-time regressions and **two new full end-to-end SQLite integration tests** (no ledger mocks, no network). These integration tests train an E2A-style model on synthetic candles, write an actual prospective forecast to an SQLite file, settle a completed next-hour event from a later preserved snapshot, check the resulting Brier and reject settlement before the target matures. They verify software behavior, not market accuracy. The full repository TypeScript/Python/production suite remains unverified.

**One command to replay the full frozen, real-source experiment after cloning the branch:**

```sh
bash scripts/replay-veto-zero-frozen.sh
# Optional separate output folder (will never overwrite):
bash scripts/replay-veto-zero-frozen.sh .veto-zero/replay-20261101-second
```

The script runs offline unit tests, the archived Binance 60/20/20 Python holdout, Python four-fold expanding walk-forward and the source integrity/governance checks before publishing a **complete local evidence folder**. The script itself passed `bash -n` and a fail-closed missing-dependencies smoke test. This real-archive Python replay has **not yet run** in the present environment because the private GitHub repository cannot be cloned directly from the isolated Python container; do not claim Python results for real Binance data.

**CI startup blocker:** GitHub Actions returns `BuildFailed` / `startup_failure` with **zero scheduled jobs** (example [run #41305133918](https://github.com/margaryanlabs/decision-command/actions/runs/41305133918)). This occurs before Python checkout. The repository already has [issue #507](https://github.com/margaryanlabs/decision-command/issues/507) documenting possible account/policy/billing/workflow registration causes; none is verified. No production deployment or trading admission is authorized.


## Phase 8 — cross-engine parity and verified local end-to-end execution

**New, tested components:**

- `offline_parity.py` compares the *actual Python four-window output structure* to the previously saved independent JS retrospective diagnostic: identical UTC fold boundaries, 288 observations and event counts per fold, 3-asset event counts and Brier values, four-factor vs range-only deltas, 1,152 pooled observations and aggregate error. Brier tolerance: **1e-7 absolute**; anything outside causes a fail-closed result.
- `offline_walk_forward.py` now records per-asset **event counts** (not only per-asset Brier) to make cross-engine event-label parity check possible.
- `scripts/replay-veto-zero-frozen.sh` now **requires cross-language parity and source governance checks before finalizing a report bundle**. False source identities, missing/altered folds, mismatched timestamps, model probabilities or label counts are not silently accepted.
- The scientific admission gate still always denies real trading, regardless of model error or cross-language parity.

**Verification actually executed locally (2026-11-01):** **70/70 offline Python tests PASS**, including 2 exact-time regressions, 2 real SQLite end-to-end integration tests with synthetic OHLCV, 5 JS-vs-Python parity-contract tests and all earlier suites. The complete Bash pipeline also ran successfully against a fully synthetic 798-bar/asset dataset, producing holdout, walk-forward, governance, parity and test logs in one evidence bundle. It verified `PASS_WITHIN_1E-7` on aligned synthetic reporting and `trading_admission: DENIED`. Negative-path tests of deliberately altered fold metrics, source/date mismatches and event counts correctly rejected those invalid cases.

**Exact GitHub blob SHA matched the tested local files** for `offline_parity.py`, `test_offline_parity.py` and `replay-veto-zero-frozen.sh`.

**Crucial qualification:** the cross-engine smoke-test's JS-shaped report was generated from the Python **synthetic** output in order to test the parity validator and full script wiring. Therefore it is a contract and integration test, **not an independent algorithm replication**. Running the same pipeline on the **original real-source GitHub archive** remains an open execution gate; the local Python sandbox has no direct private GitHub network checkout, and GitHub Actions continues to fail before allocating runner jobs. Do **not** claim real-source Python/JS parity, alpha, profitability or scientific discovery.

## Phase 9 — reproducible JS four-fold historical evaluation

New `scripts/reproduce-veto-zero-js.mjs` and `tests/reproduce-veto-zero-js.test.mjs` independently recompute the 4-fold E2A-style historical diagnostic on the exact frozen BTC/ETH/SOL hourly archives, validate original source SHA-256 hashes and UTC windows, and reject contradictions with the archived diagnostic.

Run on the research branch:

```
node scripts/reproduce-veto-zero-js.mjs --archive-dir research/veto_zero/frozen_sources/2026-11-01T100000Z --reference research/veto_zero/frozen_sources/2026-11-01T100000Z/walkforward_js_crosscheck.json --out .veto-zero/js-replay.json
node --test tests/reproduce-veto-zero-js.test.mjs
```

A separate actual-source JS calculation using read-only GitHub archives independently matched the earlier reported fold scores and labels (1,152 pooled observations, 154 events). Brier: 0.10768946 four-factor versus 0.10772304 range-only; just 2/4 fold wins. The recalculated observation is saved as `reproduced_js_readonly_20261101.json`. No stable incremental edge, forward alpha or trade admission is established.

Local Node 22 equivalent: 7/7 synthetic source-contract tests passed. The exact committed Node tests on the real archive have not yet run in a full checkout, and the Python real-archive replay remains blocked. Original 70 Python offline tests passed locally on synthetic fixtures only.


## Phase 10 — pin the *actual* archived market bytes (not just a self-consistent manifest)

Local sandbox archives with the same filenames as the original data were inspected and found to contain **synthetic fixture candles** (e.g., prices near 100 rather than the archived real market). A generated synthetic `manifest.json` and its matching SHA256 values can be self-consistent, but cannot constitute original Binance evidence.

The new `offline_real_archive_gate.py` therefore pins **exact** source identities to the original files already committed under `research/veto_zero/frozen_sources/2026-11-01T100000Z/`. This extra check is deliberately separate from the earlier general-purpose fixture-friendly `offline_reproduce.frozen_source_check`.

Pinned source IDs:

| Original source | SHA256 prefix | Original Git blob SHA-1 |
| --- | --- | --- |
| BTCUSDT.json | `4ea0fe623026` | `80c55b8ff2e3bc30efda5b2b5910a9d9801cd8b3` |
| ETHUSDT.json | `cd469431aed3` | `1fd0c15a8bbdcbe02206e1b947cf75c34c1989dc` |
| SOLUSDT.json | `7b11f3e9ebaa` | `cf50ddd9626925fea184d2a2a9e85e805eed5be8` |

The manifest itself is independently pinned to Git blob `5f40d79f4b746b5918834ca86ad698c7b1fd13ea`. The gate checks all complete, hardcoded source SHA-256, Git blob SHA-1, byte lengths, 798 closed-hour candles per asset, the exact 2026-09-29 04:00 UTC to 2026-11-01 10:00 UTC time range, and preservation of research-only source claims. Those source SHA and Git blob values were refetched and cross-checked from the actual connected GitHub repository in this development session.

**Mandatory replay order:** `scripts/replay-veto-zero-frozen.sh` now invokes the exact-original gate **before running test suites, training, numerical evaluation, or publishing any report**. On the synthetic local fixtures it exits with `PINNED_ORIGINAL_MANIFEST_MISMATCH` and produces **no successful research bundle**. This blocks accidental rebranding of synthetic fixture calculations as verified market results. The gate does not authenticate Binance itself and privileged editors can still change repository code and checksums together.

You may run the identity gate directly after checking out PR #691:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_real_archive_gate \
  --archive-dir research/veto_zero/frozen_sources/2026-11-01T100000Z
```

**Local verification:** 5 added unit tests for exact-source identity and tampering, **75/75 total offline Python tests passed**, matching Git blob SHA hashes for both new Python module and tests, `bash -n` passed and a complete fail-closed shell smoke-test successfully refused the local synthetic archive. **A successful real-archive Python replay is still NOT established** because the available Python container lacks the original raw GitHub private-file bytes and has no GitHub network access. GitHub Actions continues to report runner `startup_failure` before allocating jobs. No main merge, production deployment or trade authorization has occurred.


## Phase 11 — capture integrity and settlement source-history continuity (2026-11-01)

A review of prospective public-source capture and next-hour outcome settlement identified and fixed three independent evidence risks:

1. **Incomplete capture after a disk error.** `offline_candle_snapshot.main` used to create or reuse a destination directory and then write three source files sequentially. A failure on the second write could leave an incomplete BTC-only source directory. It now requires a **new, exclusive** destination directory, and on a caught write exception removes only its own files and attempts to remove the incomplete directory. It cannot overwrite an existing capture. This is exception rollback, **not an OS crash-atomic durability guarantee**.
2. **Three assets from different hourly windows.** Public-provider calls occur sequentially and might cross a UTC hourly boundary. All three returned closed-candle time sequences must now match **exactly** before anything is written. Mismatch is rejected with `SOURCE_CROSS_ASSET_TIMELINE_MISMATCH`. The last write is `capture_receipt.json` with a timestamp, declared source endpoint, all three raw source SHA-256 checksums, common row count, `complete:true`, and explicit `exchange_attested:false`. The receipt verifies local capture completeness when reconciled with bytes, not exchange authentication.
3. **Undetected historical revisions at settlement.** `offline_risk_settlement.py` previously compared only the final historical candle between the original source and later snapshot. It now checks **every overlapping original closed candle** for equality, with at least 25 overlapping bars required, before calculating the next-hour event. This permits a legitimate rolling window to discard old data but rejects revised shared history. The core reader additionally requires the raw Binance kline `close_time` field to equal `open_time + 3,600,000 - 1` milliseconds.

**Validation:** 8 added Python regression tests, **83/83 total local offline tests passed** (Python 3.13), including partial write rollback, existing-output refusal, cross-asset hour mismatch, false close timestamp rejection, earlier-history tampering and valid rolling 25-bar overlap. The six modified source/test GitHub blobs matched the locally tested bytes by SHA-1. A separate read-only inspection of the **original GitHub BTC/ETH/SOL archived 798 rows each** found zero invalid close-time fields, so the new strict source format does not reject the known original archive.

**Important scope:** Original real-source Python retrospective reproduction and Python/JS agreement are still **not executed** in this local environment because the private GitHub raw files are not mounted there. All Python regression fixtures are synthetic. GitHub Actions still fails at runner startup with no scheduled jobs. No market alpha, prospective accuracy, trade permission, production change or paid deployment is implied.


## Phase 12 — cross-engine input identity, not just matching Brier numbers (2026-11-01)

The reproducibility audit found two provenance gaps. Both are now corrected on the research branch:

1. `scripts/reproduce-veto-zero-js.mjs` previously checked the source SHA256, timestamp and OHLCV data but **did not verify the original Binance kline close-time column**. Python's source reader already required it. Node now explicitly requires `row[6] === row[0] + 3_600_000 - 1`, for every candle, and a negative test rejects a forged close-time field even when an attacker recomputes the modified source SHA256 and manifest byte length. The locally tested equivalent Node suite passed **8/8** tests.
2. `offline_parity.py` previously compared Python and JS event counts and Brier metrics without independently binding **both reports to the same source bytes**. Its CLI now **requires** `--archive-dir`. It compares the Python report's input SHA256, the JS report's archived Git blob SHA-1, and (if provided) JS SHA256 against actual source-file contents for BTC/ETH/SOL. If any source identifier differs, parity fails regardless of matching scores. Output explicitly distinguishes `BOTH_ENGINES_MATCH_ARCHIVED_BYTES` from an unverified in-memory comparison. Two extra tests confirm changed/missing source provenance is rejected.

The one-command `scripts/replay-veto-zero-frozen.sh` also now passes `--archive-dir` to the parity gate, in addition to the already existing exact-original source-pinning step.

**Local checks:** **85/85 Python offline unit tests** passed on synthetic fixtures and **8/8 Node source-integrity tests** passed locally. Shell script syntax check passed. The original frozen Binance archive's 2,394 rows had been checked against the strict close-time condition in the prior phase. The actual private GitHub raw source archive is *still not mounted* inside the local Python runtime; these software checks do **not** establish a real-source Python parity result or an independently validated predictive edge.

Exact command for direct cross-engine/source verification on the *original* source files:

```sh
PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_parity \
  --python .veto-zero/replay-20261101/walkforward-python.json \
  --js research/veto_zero/frozen_sources/2026-11-01T100000Z/walkforward_js_crosscheck.json \
  --archive-dir research/veto_zero/frozen_sources/2026-11-01T100000Z \
  --out .veto-zero/parity-source-checked.json
```

**No automatic trading, no production merge, no new paid infrastructure.** GitHub Actions runner `startup_failure` remains unresolved.
