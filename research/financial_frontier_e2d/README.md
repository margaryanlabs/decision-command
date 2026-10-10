# FINANCIAL FRONTIER — E2D PROSPECTIVE FREEZE
## A genuinely future-period research protocol, not a backtest
**Prepared 2026-10-10 · FROZEN PROTOCOL · NO FUTURE RESULT AVAILABLE**

### Scientific reason for this experiment
E2A/E2B/E2C were performed retrospectively in overlapping 2026 calendar periods. E2C tested new XRP/DOGE/ADA contracts on a different exchange, OKX, using coefficients originally trained on Binance BTC/ETH/SOL and compared a 4-factor forecasting model against a range-only baseline. Although retrospective improvements appeared, the test was designed after previous work, samples shared global crypto shocks, and extra model search raises multiple-testing concerns.

**E2D aims to remove the most important source of overstatement: studying the same historical period and then constructing an evaluation rule after seeing its results.** No later adjustment of coefficients, thresholds, universe, labels or primary comparator is permitted without launching a separately numbered experiment.

### The freeze is a concrete versioned artifact, not a promise
`FROZEN_PROTOCOL_2026-10-10.json` fixes before the future observation window:
- Training: Binance USD-M BTC/ETH/SOL, 8,049 historical training rows, 2,682 chronological validation rows, 1-hour label boundary embargo.
- Models **with full numerical coefficients**, training-only feature means/scales, exact feature construction, freeze-era constant training rate, high-risk threshold **0.16483099425274406**. The 4-factor model and the **range-only** fixed challenger must never be refitted on OKX future-period data.
- Future evaluation instruments: **OKX XRP-USDT-SWAP, DOGE-USDT-SWAP, ADA-USDT-SWAP**.
- **Decision-hour window: 2026-10-11 00:00 UTC through 2026-11-09 23:00 UTC** (720 intended hours/instrument, 2,160 forecasts total).
- Each prediction can be produced only after its 1h input bar closes. The outcome label uses the **next** closed hourly bar. Final honest full-window scoring is embargoed **until 2026-11-10 01:00 UTC**.
- Primary endpoint: paired 4-factor minus range-only Brier difference on matching valid instrument-hours. A descriptive 95% joint UTC-hour-block bootstrap (1,000 repetitions, 24h blocks) must entirely fall below zero before the primary exploratory gate is considered passed. Otherwise, report failure/inconclusive — no silent change of test.
- Explicit minimums: 500 valid common UTC hours, 50 events, strict source continuity and valid confirmed exchange candles. Coverage/false positives/missed moves/ROC-AUC/PR-AUC/calibration are important supplementary outcomes but do not replace the primary endpoint.
- **Even if a descriptive primary gate passes, E2D is NOT proof of a new law.** Established HAR/GARCH/advanced volatility benchmarks, new systemic regimes and protected multiple-testing inference are still required.

### What is actually implemented now
`core.mjs`: pure standard-library scientific logic. Implements:
- `parseOkx`: checks confirmed 1h candles, timestamp ordering, gaps, conflict duplicates, positive quote notional, OHLC integrity and input-as-of boundaries.
- `featuresAt`: uses the current **closed** decision bar and earlier observations only; no future features.
- `predict`: uses only hard-frozen numerical coefficients; independent feature clipping; no learner is imported.
- `forecastRecords`: writes probability, decision/target timestamps and SHA256 fingerprints of the frozen protocol, decision bar and feature vector; `prospective_attested=false` by design.
- `evaluate`: refuses scoring before **2026-11-10 01:00 UTC**; rejects incomplete, duplicated, changed or tampered forecast rows; returns Brier, descriptive block uncertainty, event rates, false alarms and missed events. Never creates trading instructions or upgrades source trust on its own.
- `cli.mjs`: local-only command with **no exchange network** and **no production effects**. `--mode forecast` deliberately emits only the **latest closed decision hour** to prevent opportunistic hindsight backfilling with today's timestamp; missed hours must remain missing until independently explained.

### How to operate on real future data (after the specified time)
Node >=22. Native OKX original hourly candle JSON arrays, one per permitted instrument:
`XRP-USDT-SWAP.json`, `DOGE-USDT-SWAP.json`, `ADA-USDT-SWAP.json`.
All files must contain the full contiguous lookback back to **at least 2026-10-09**, and all returned bars must have `confirm = "1"`.

~~~sh
node research/financial_frontier_e2d/cli.mjs --mode inspect
node research/financial_frontier_e2d/cli.mjs --mode forecast \
  --data-dir /secure/path/to/okx-closed-candles \
  --asof 2026-10-11T02:00:00Z >> private-e2d-forecast-log.ndjson
# Repeat hourly only while exchange data and timestamps are genuinely current.
# Missing hours CANNOT be backfilled and passed off as real-time forecasts.
~~~

Full-window score (only after the last event has matured, with a previously committed set of **all** 2,160 forecasts):
~~~sh
node research/financial_frontier_e2d/cli.mjs --mode evaluate \
  --data-dir /secure/path/to/okx-closed-candles \
  --forecasts private-e2d-forecast-log.ndjson \
  --asof 2026-11-10T01:00:00Z
~~~

If the exchange has missing history, a forecast was not published on time, or a packet is invalid, the **strict completeness gate fails**. Record failures in an incident annex rather than hiding or relabeling them.

### Crucial scientific honesty: timestamp attestation
A local JSON field `produced_at_utc` is **NOT** a trusted record of actual forecast creation. External append-only timestamped commits (with integrity-verified file hashes) or another independent witnessing service must commit each forecast **before its target candle closes**. `evaluate()` does **not** attempt to verify GitHub timestamps or secretly convert local timestamps to true proof.

If an independently timestamped forecast ledger is unavailable, the report must say `RETROSPECTIVE_REPLAY_OF_PRE_FROZEN_MODEL`, even though the model itself was frozen in October. The current code does exactly that; the entire 30-day future run has **not** been executed. Any claim of a fully prospective prequential test before receiving and verifying external timestamp evidence is prohibited.

**Operational gap:** a 24/7 hourly data acquisition and immutable witness service has NOT yet been deployed. GitHub Actions were previously unreliable. The user has not approved adding paid infrastructure or unattended trading. Neither the current code nor the daily research watcher constitutes an hourly autonomous experiment.

### Known methodological limits
- `range_only` is fixed in the protocol as an adversarial comparator but this is still one form of volatility-clustering baseline; no quantitative HAR/GARCH and nonlinear model challenger is yet productionized in the E2D primary test.
- Missingness near rapid market dislocations is likely informative. This strict protocol fails on gaps rather than treating missed crises as benign data.
- The experiment predicts **unsigned** hourly magnitude exceedance, not direction or profits; false alerts and missed events must be reported.
- Original historical 2026-10-10 training source-arrays were accessed through read-only connected APIs; their input SHA256 was NOT captured. Frozen coefficients are genuine from that run and protected here by immutable Git history, but complete data-passport reproducibility is still a pending gate.
- 3 assets share crypto systemic shocks. Resampling UTC-hour blocks together avoids naively counting correlated asset outcomes as independent, but does not solve all dependence or multiple testing.
- Final published evidence must identify **missing** windows, any time drift, and false alarms. A model should not be described as effective merely because its AUC is above random on one crypto month.

### Current status
**FROZEN AND AWAITING FUTURE DATA**. The actual experiment has not happened; the local synthetic tests are only proof that the software fails closed on key integrity violations. Do not present a fabricated E2D effect size, model comparison, future signal or profit.

Full pre-registration manifest and code are on GitHub in this draft research branch; no mutation of VETO risk engines, decisions or live trading.
