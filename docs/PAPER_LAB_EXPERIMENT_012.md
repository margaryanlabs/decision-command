# VETO Paper Laboratory — Release Gate

Status: **experimental, historical replay only**. This document is the working scope for the separate `/paper-lab` product surface. No continuous forward execution, broker orders, research validation or deployed feature is claimed in this PR.

## Existing VETO components to preserve

- Academy 006 Strategy Lab has synthetic train/OOS logic.
- Academy 009 Research Lab and 011 Discovery Bench have chronological data methods and quarantined evidence handoffs.
- `src/data/account/use-paper-sandbox.ts` holds a separate local balance placeholder.
- `src/data/account/use-server-paper-portfolio.ts` calls existing authenticated `veto_get_paper_portfolio` and `veto_upsert_paper_portfolio` RPCs.
- The VETO research runtime includes paper execution policy, risk accounting, intent lineage and result structures. Those are **not** silently connected to this public educational simulator.
- Experimental Alpha Factory remains an independent draft PR (#452). Importing its unvalidated research candidates into a virtual trading experiment is not scientific promotion.

## Included in this PR: V0.1 historical replay

A premium white/red/charcoal visual interface with responsive price tape, manual queued virtual orders, two predefined rule strategies (SMA8/21 and 20-bar breakout), 1/20/100-bar chronological advancing, selectable $100/$1k/$100k/$1m initial *virtual* capital, cash/exposure/equity, cost-aware ledger, trades marked on chart, drawdown, baseline and local JSON export. Accepts explicit read-only public BTC/ETH/SOL perpetual 1h closed candles from existing Academy ingress; otherwise uses an explicitly labeled synthetic series. Source errors do not fall back silently. The experiments are client-side and reset when the page is reloaded; no server-side state, login or persistent forward performance claim.

Simulation assumptions:
- Position is cash-collateralized long-only, no borrow, leverage, short or deposits.
- All signal inputs are observed closes through index `t`; orders queue at `t`, and simulated fills occur at **close[t+1]**, delayed by one complete bar.
- Fixed per-side commission 10 basis points and adverse slippage 5 basis points; settings embedded in session export.
- Fees deducted from virtual cash/proceeds; partial sells release proportional cost basis; equity mark-to-close is a simple accounting convention (not a liquidation quote).
- Source data contains *only* OHLCV/close information, not executable quotes. No depth, spread, impact model, funding, liquidation, exchange risk, queue priority or partial fills. Simulated fills are optimistic and not verified.
- The rule-driven accelerated button only runs an already available **historical sample**. Changing rules after viewing outcomes invalidates claims of holdout independence. No proof of alpha and no authorization to the production trade bot.
- Exported local JSON is user-controlled and untrusted; it has no verified source signature and cannot be passed into VETO portfolio proof or Frontier promotion as validation.

## Proposed next phase: V1 Forward Paper Exchange (not implemented)

1. **Separate experiment identity**: per-user `research_experiment_id`, `hypothesis_version`, `data_snapshot_id`, `strategy_version`, immutable run configuration, fixed starting capital and immutable events.
2. **Real forward clock**: backend daemon subscribes to exchange market data; all observations stamped at ingestion UTC and persisted before strategy evaluation. No retroactive replay is labeled forward.
3. **Independent simulators**: cash, margin, maker/taker fees, funding, mark prices, liquidation, order type and time-in-force, spread/latency/slippage models by venue. Partial fills and rejected orders recorded. Cost assumptions visible beside P&L.
4. **Event-sourced ledger**: `paper_orders`, `paper_fills`, `paper_positions`, `paper_equity_snapshots`, `paper_strategy_runs`, `paper_alerts`; immutable append-only transitions, idempotency keys, heartbeat and stale data safety. Isolate from real order router; default PAPER_ONLY capability.
5. **Manual & auto with same accounting**: auto uses frozen tested strategy version, operator can pause/stop; risk manager imposes per-trade and daily loss, max leverage/exposure, stale feed stop and kill-switch. App closed must not affect server strategy.
6. **Research gate**: Research Registry (proposed) → frozen specification → historical replay → walk-forward / OOS → registered forward paper → independent evaluation → review; never auto-push to live execution. Report negative results and multiple-hypothesis attempts.
7. **Comparative tournament**: same timestamps, market/reference data, same capital, same conservative cost policy; benchmarks and drawdown displayed; guard against ranking by lucky small samples.
8. **Visual future**: candle/order chart with fill markers and latency bands, animated stepper, portfolio risk heatmap, regime ribbon, experiment timeline, evidence panel, strategy A/B arena, scientific passports and version diffs. Mobile first (sticky trading panel, timeline swipe).

### V1 release gates

- No executable exchange credentials; segregated paper DB and keyless data adapters.
- Independent numerical / fee accounting and precision tests; property tests (no negative cash on spot, conservation, no future data leakage).
- Reconciliation and recovery tests for worker restart, duplicate events, missing candle, latency and gaps.
- Security / RLS / idempotency; quota and scheduled worker uptime; timestamp freshness and verifiable provenance.
- Visual QA desktop/mobile and browser roundtrip, actual market source smoke test; source interruptions must fail closed.
- Document SIMULATED / REPLAY / FORWARD clearly everywhere; do not fabricate real-money gains or a $100→$1m track record.

## Existing / nearby competition

TradingView has a chart-integrated paper account and order tickets. QuantConnect supports algorithmic live-data paper brokerage. VETO’s differentiation should therefore be the traceable *scientific link* hypothesis → frozen rule → observed paper lifecycle → falsification evidence, not generic paper trading alone.

## Activation status

This PR should remain draft until Vercel preview, typecheck, UI/mobile and actual exchange feed are verified. It does not merge #452, modify live trading safeguards, modify Supabase, enable Actions or authorize any real order.

## V0.2 Research Arena 013 — implemented in this draft

A second dedicated route `/research-arena`, independently linked from Academy and Paper Lab, simulates **five synchronized virtual accounts on the same historical sample**: SMA8/21 momentum, 20-bar breakout, mean reversion, cost-aware buy-and-hold and unchanged cash control. This is a side-by-side controlled *illustration* of strategy divergence, not scientific confirmation of Financial Frontier candidate hypotheses.

- Identical bars, start timestamps, virtual starting balance, fee and adverse slippage for all five accounts.
- Trading signals use only revealed closes and fill at the *next* close with the same cost policy.
- Unified synchronized stepper (1 / 20 / 100 historical candles), comparative capital curves, model-focus selector, ranking, drawdown, costs, fill ledger totals and local JSON export.
- Dataset explicitly tagged SYNTHETIC_DEMONSTRATION or PUBLIC_EXCHANGE_CANDLES_UNVERIFIED. Public data are requested on click through the existing Academy reader; errors never silently turn into synthetic data.
- RU/EN/HY responsive UI and Academy integration. No exchange credentials, writing to Supabase, background paper task or real-orders path.
- `tests/academy-paper-arena.test.mjs` includes synchronized-clock accounting, cash/buy-hold controls, future-data perturbation, adverse cost comparison, untrusted export and tamper/fail-closed guard.
- Parameters are frozen for the current local run; applying changes resets the experiment. Reloading erases the local run. User-specified Financial Frontier hypotheses cannot be executed as arbitrary code or misrepresented as validated models.

**Scientific warning:** Ranking model performance on a viewed historical sample is exploration. Running many strategies and selecting the winner *without new precommitted observations* creates multiple-testing and post-selection bias. If the platform evolves into forward paper trading, model IDs must bind to a frozen versioned scientific spec, not mutable labels.

**Preview and production boundary:** do not merge to main without verifying Vercel prebuild/tests, mobile layout and actual read-only exchange API accessibility. An independent, continuously-running authenticated forward paper worker with immutable timestamped event ledger remains NOT IMPLEMENTED.

## V0.3 — visual risk observatory (implemented in this draft)

The experiment gains a chart-first quantitative UX without asserting fake scientific authority:

- Research Arena: Recharts-powered *drawdown profile* of each selected model vs passive benchmark, *cumulative return difference in percentage points* vs cost-aware buy-and-hold, and *one-bar virtual returns histogram*. Tooltips, risk cards, model-specific simulated execution tape and local data labels are all derived from revealed candles only.
- A five-step **Research Evidence Passport** makes SOURCE → DEMO RULES → HISTORICAL REPLAY → FORWARD PAPER → INDEPENDENT REVIEW explicit; the last two are deliberately marked *not operating / not validated*.
- Manual Paper Lab: performance chart of virtual strategy net result against **gross** (cost-free) Buy & Hold and running peak-to-trough drawdown comparison; benchmark cost differences are named on the chart.
- Pure derivation modules `arena-analytics.ts` and `replayPerformanceSeries`, with chronology and no-future invariants in prebuild tests.
- This is an incremental, additive upgrade to the existing draft PR #466. It does not change Supabase schema, account integration or production bot.
- Source bars are still close-only; do **not** draw invented candlesticks or volume. An authentic OHLCV/provenance upgrade can be a separate reviewed phase.

### Verification still required

Vercel preview **READY** alone verifies build/test execution, not mobile visual polish or exchange data API availability. Real browser smoke checks, accessibility review, and historical data fetch status must be verified before production release. This feature branch remains draft; no live-forward execution or persistent server-side simulation is advertised.

## V0.3 read-only Financial Frontier registry bridge

The Research Arena loads `/research/frontier-ledger.json` from VETO's public files and displays **actual published studies** (including inconclusive and negative results), observational sample counts, provenance class, source PR links, and Russian/English scientific conclusions. Armenian UI uses the English research title/result because the ledger does not currently publish Armenian translations. The response is schema-checked before display and is not replaced with invented fallback data on fetch errors.

**Deliberate authority separation:** published research entries are not immediately executable strategies. No automatic strategy mapping, risk permissions, model promotion, external arbitrary code evaluation or researcher-provided orders are enabled. A rigorous mapping must first specify an executable versioned strategy and prospective independent testing protocol. The lab's five strategy templates remain labelled demonstrations and are not represented as trading implementations of E0/E1/etc.
