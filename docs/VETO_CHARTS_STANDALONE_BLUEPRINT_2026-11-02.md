# VETO Charts — Standalone Product / Shared Intelligence Core
**Status:** Architecture proposal, not a released product.  
**Date:** 2026-11-02  
**Source of truth:** `margaryanlabs/decision-command` (main), with existing AutoCharts implementation under `feat/veto-autocharts-workspace-20261027`.

## Decision
Launch **VETO Charts** as the first focused customer-facing VETO product. Keep **VETO Core** as a shared, versioned engine and research infrastructure. Do not expose all VETO Labs, Frontier, Operator, Risk, Paper and Academy workspaces in the Charts navigation.

The long-term VETO ecosystem is a **federation of products**, not a monolithic interface:
- **VETO Charts** — explainable technical chart analysis (first customer product).
- **VETO Intelligence** — market regimes and decision-quality reasoning.
- **VETO Research / Lab** — falsifiable research, scenario testing, replay, calibration.
- **VETO Portfolio** — exposure, positions, risk (later).
- **VETO API** — separately rate-limited, permissioned analytical access (later).

A unified identity, entitlement model, design language, audit IDs and shared versioned APIs should enable cross-product workflows later. Product independence comes first.

## Existing implementation verified in the AutoCharts feature branch
- `src/domain/auto-chart-analysis.ts`: deterministic, closed-candle-only analysis for 5m/15m/1h/4h/1d with EMA 20/50, RSI 14, ATR 14, confirmed swing pivots, support/resistance clusters and Fibonacci.
- `src/routes/_shell.charts.tsx`: BTC/ETH/SOL chart UI with multiple analysis overlays and source-state handling. Chart currently uses inline SVG.
- `tests/auto-chart-analysis.test.mjs`: test coverage for malformed/future/current candles, chronology and gaps, observed-only levels and stale source handling.
- `docs/veto-autocharts-telegram-contract.md`: proposed cross-client server endpoint and Telegram experience explicitly **not implemented**.

**Do not market or label as shipped:** a durable server analysis API, immutable prediction ledger, calibrated forward outcomes, Telegram integration, full Elliott-wave classifier, streaming multi-venue ingestion, or automatic trading permission.

## Product promise
"Every line has a reason. Every hypothesis has a record."

**User journey:** choose instrument and timeframe -> open readable chart -> see 2-4 meaningful levels and conditional hypotheses -> click any annotation to inspect source points and invalidation -> save a timestamped hypothesis -> see a later independent outcome and revision trace.

No forced BUY/SELL verdict. WAIT/INSUFFICIENT/STALE are first-class product outcomes.

## Five candidate differentiators — measurable requirements

### 1. Evidence Lines / Why This Line
Each plotted level references source provider, symbol, venue, timeframe, closed candle timestamps, pivot IDs, cluster rule, distance/touch count and analyzer version.
- Clicking line must highlight supporting pivots on the chart.
- Explain when line was *confirmed*, not just where its historical pivot occurred.
- A user can reproduce the number from recorded inputs and a pinned engine version.
- Missing source inputs must never be silently invented.

### 2. Time Capsule / Proof Ledger
Append-only snapshot with a unique `analysis_id`, `calculated_at`, `information_cutoff`, provider watermark, OHLCV source digest, engine version, scenario contract, and state transitions.
- A subsequent analysis creates a **new** revision; it cannot overwrite prior scenarios.
- Store a canonical snapshot and future adjudication separately.
- Outcomes evaluated only after a pre-registered horizon with a fixed rule, including ambiguous and censored outcomes.
- Include abstentions, invalidations and failed hypotheses in denominators.
- A shareable public receipt reveals no account or sensitive portfolio data.

### 3. Contradiction Engine / What Changes My Mind
Assess candidate thesis against higher-timeframe direction, nearby contradictory levels, data freshness, volatility regime and (when available) derivative/volume observations.
- Output affirmative evidence, counter-evidence, missing evidence, and explicit falsification conditions.
- Separate "unavailable evidence" from "evidence against".
- May conclude WAIT or NO THESIS with a clear reason.

### 4. Chart DNA / Point-in-Time Historical Analogues
Search past market episodes for similar structure **using features available at the comparison timestamp only**.
- Report sample size, selection rule, regime distribution, outcome dispersion, and analogues that failed.
- Prevent overlap/leakage with purged time-series splits and strict point-in-time data joins.
- Do not treat image-similarity alone as a calibrated forecast.

### 5. Decision Delta / Intelligent Level Watch
Monitor user-saved hypotheses and inform about **material changes in evidence**, not ordinary price noise.
- Show side-by-side prior and current analysis; explain why line or thesis changed.
- Confirm breach/reclaim on defined closed-bar conditions; deduplicate notifications.
- User controls market list, timeframe and frequency. Rate-limit all notifications.

## Architecture boundaries
**VETO Core (shared):** canonical provider adapters, OHLCV quality/freshness contracts, deterministic analysis, source provenance, audit IDs, regime features (only when verifiably available), event/outcome validation.

**VETO Charts API (new, read-only first):** `GET /api/charts/analysis?symbol=BTC&interval=1h` or a versioned `/v1/` equivalent; return `engine_version`, `source`, `observed_at`, `calculated_at`, `source_watermark`, `status`, `indicators`, `levels`, `evidence`, `scenario_candidates`, `allowed_to_trade:false`. Explicit error states for source unavailability, stale candles and insufficient history.

**VETO Charts Web (standalone front end):** single-purpose route surface and brand, reuse versioned core/API rather than importing unrelated VETO frontend workspaces. Mobile-first. Avoid building a second chart algorithm in the UI. Begin by extracting the currently working AutoCharts experience without destabilizing the existing site.

**Telegram client (later):** consume the identical server output, subject to applicable Mini App payment rules; never replicate the analysis algorithm in the bot.

**Storage:** append-only analysis receipts and outcome ledger in a durable store with backups; high-volume candles and features can be in a separate analytics store. Do not make release depend on the suspended Railway/Supabase production environments. Prove the replacement persistence/retention path before advertising long-term history.

**Operations:** cache/dedupe ingestion, provider quotas, exchange outages, latency budget, signed/restricted sharing, entitlement limits, privacy controls, audit logs, and model/feature version pinning. Check market-data licensing and redistribution constraints.

## Delivery slices (sequential)
0. Baseline: compare main with the AutoCharts feature branch, preserve working tests, verify exact released/unreleased status. Freeze API vocabulary and non-goals.
1. Analysis kernel: extract deterministic closed-candle engine into a reusable module with point-in-time/confirmation tests. Reject invalid or stale inputs.
2. Read-only API: provider cache, normalized response, provenance and limits; web chart consumes it. No trade execution.
3. Evidence Line UI: supporting pivots, explanations, invalidation rules, responsive drawing tools.
4. Proof Ledger: append-only snapshots, fixed future evaluation definitions and honest public scorecards.
5. Contradiction Engine & Level Watch: multi-timeframe evidence, abstention, change-only notifications.
6. Standalone product surface: dedicated web app, identity/entitlement integration, onboarding, free analysis quota. Validate with real users before broad feature expansion.
7. Advanced Chart DNA / derivatives / Telegram / Portfolio links only after measurement and source readiness.

## Release acceptance gates
- Inputs from a real provider with recorded provenance; never synthetic demo prices presented as live.
- Stale, missing, inconsistent and insufficient data represented explicitly and tested.
- Every level is reproducible by engine version and a bounded source window.
- Saved scenarios cannot mutate retroactively; later evaluation cannot backfill predictive context.
- Baseline comparisons include naive models (random walk, static pivots, common indicators) and proper time-series holdouts.
- Metrics report evaluated n, unscored n, losses, invalidations, class imbalance, calibration and cost/slippage assumptions where relevant.
- Screen-reader and mobile navigation, acceptable chart interactions on low-end devices.
- Operational validation of API quotas, cache, rate limits, terms and permissions before paid launch.
- No profitability guarantee, no unverified "X% accurate" marketing.

## Commercial validation
Start with BTC/ETH/SOL and a few closed-candle timeframes. Interview active traders; evaluate task completion, number of analyses initiated, meaningful return usage, saved hypotheses and paid intent. Test a bounded free tier and one simple paid tier before designing a broad pricing matrix. Do not equate hypothetical subscriptions with revenue evidence.

## Architectural anti-goals
- No full Bloomberg/TradingView clone.
- No VETO universe front page inside VETO Charts.
- No speculative performance scores, fabricated probabilities or hindsight-painted lines.
- No automatic execution connected to read-only research without a separate reviewed risk/execution boundary.
- No hard fork of the engine into Web/Telegram/mobile.
- No forced database/infrastructure migration before a standalone launch experiment.

## Immediate next implementation PR
Create the versioned server-side read-only analysis contract from the existing `auto-chart-analysis.ts` under a new implementation branch, with parity tests between direct analysis and API output, status/provenance coverage and safe-rate limiting. Keep deployment and production configuration unchanged pending an explicit release gate.
