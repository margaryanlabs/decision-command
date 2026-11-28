# HELIX Logic retrospective / Q-003 gate — 2026-11-28

Baseline: release/veto-charts-v134-production-candidate-20261111 @ 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553. Default main @ 5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05 is not selected as the research baseline. No production or active Chart/AI branch modifications.

## Evidence and gaps
| Component | Evidence on pinned release tree / PR | Status and gap |
|---|---|---|
| Research evaluator | src/domain/veto-helix-research.ts | IMPLEMENTED deterministic D1/H4, EMA/ATR, trend/uncertain, costs, liquidity gates; not alpha-validated. |
| Market ingestion | src/domain/veto-helix-binance-feed.ts, veto-helix-funding-feed.ts | EXISTS; historical complete tick/L2 datasets and current ingestion health not verified. |
| Paper | src/domain/veto-helix-paper-simulator.ts, supabase/functions/veto-helix-paper-worker/index.ts | IMPLEMENTED model for Binance USD-M, one position/run, 1x linear notional, not margin/liquidation engine. Current hosted heartbeat and forward sample unverified. |
| Risk | src/domain/veto-helix-risk-mandate.ts, veto-helix-runtime-risk.ts, review/helix/qa-portfolio-entry-budget-v15.sql | Bound risk parser inspected, Paper-only 1x; transactional portfolio QA exists, current schema/runtime and live portfolio risk unverified. Do not weaken. |
| History | src/domain/veto-helix-history.ts; docs/HELIX_PRIVATE_V1_DELIVERY.md | EXISTS, prior hash-chain/replay QA recorded; independent current evidence not established. |
| Execution | PR #863 merged 35a478bda64ca0790f2481159d914438edb0f6bd; services/helix_execution; render-helix-live-spot-futures.yaml | Historical implementation and tests reported; live authorization prohibited, hosted full cycle unproven. |
| Exchange UI | PR #870 merged 1e7c12a17288b069afba638f6877b2fdd9998cbd | Historical integration, outside Logic. |
| Command Center | PR #929 merged 398fad955156e7214751cf01b6a0fc1a0074e9ac | Historical exact-QA 167/167 HELIX tests and production receipt; current runtime not checked; UI out of scope. |
| Strategy Lab and Decision Memory | services/veto_intelligence/veto_intelligence/{strategy_lab,decision_memory,regime,backtest}.py | EXISTS in separate Intelligence context; no assumption of HELIX integration or authorization. |
| Prior research | docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md; Q-001/Q-002 scripts | BACKTESTED diagnostics; final mean net observations negative for all prior candidates, no independent certification. |

Tree enumerated at exact release SHA; 41 first-page HELIX-named branches discovered, branch/PR review not exhaustive. Current Supabase schemas, hosted logs, full suite and deployment SHA have not been independently inspected. Historical reports are not present-tense runtime proof.

## Q-003 specification
New, offline-only daily spot long/cash experiment. BTCUSDT, ETHUSDT, SOLUSDT; Binance public spot klines 2024-01-01 through 2025-12-31 UTC inclusive. Each market has 731 contiguous closed daily rows; chronology, OHLCV and numeric fields checked. No market mixing. No missing values imputed. Start each window at $10,000 virtual cash; independent per-symbol simulation, no shared portfolio. Each entry spends 25% of then-current cash inclusive of entry costs; remaining cash earns zero. This is an entry allocation, not continuously enforced exposure or stop-risk cap. Cash baseline and 25% buy-and-hold baseline, four fixed candidate rules: prior close above SMA50; positive 20-day momentum; break above previous 20 closes / exit below previous 10; range proxy within 10% of SMA50 and entry 1.5 SD below previous 20-close mean, exit at mean or range invalidation. No parameter search. Signals use only completed bars, next open proxy, known final boundary close liquidation. Each active rule warms up independently for 50 days in each window, whereas buy-hold starts immediately; this difference must be considered in comparisons.

Windows: calendar 2024 research, Jan–Jun 2025 validation, Jul–Dec 2025 final diagnostic. These are historical, public, partially overlapping earlier research dates, NOT a sealed untouched final holdout. 10 and 25 bps per side modeled combined trading friction (not actual fee, spread or slippage measurement). Spot only; no funding. Daily-close drawdown omits intraday excursions; Sharpe proxy assumes zero cash rate and 365 periods, no inference of significance. No order book, capacity, partial fills, tick precision, execution lag beyond next-open proxy, actual market impact, risk stop or portfolio allocation. No raw capture retained or hash attestation for this run; CLI emits input hash for future reproducible captures. Output JSON contains all windows and both stress levels.

Seven synthetic checks executed in JS on the same function before committing; separate Node test file added but Node test runner and full repo suite not executed here. No forward worker started. No live eligibility.

## Research decision
All four candidates remain RESEARCH ONLY. Negative results retained; range reversion final positive across assets but only 8/2/1 exits and insufficient independent sample. Do not promote or tune against this final diagnostic. Cash remains valid defensive baseline, not proof of trading edge.

Sources motivating hypotheses (not proof of these implementations):
- Moskowitz, Ooi, Pedersen, Time series momentum, https://doi.org/10.1016/j.jfineco.2011.11.003
- Liu, Tsyvinski, Risks and Returns of Cryptocurrency, https://doi.org/10.1093/rfs/hhaa113
- Liu, Tsyvinski, Wu, Common Risk Factors in Cryptocurrency, https://www.nber.org/papers/w25882
- Bailey et al., Probability of Backtest Overfitting, https://escholarship.org/uc/item/4w1110bb
- Bailey and Lopez de Prado, Deflated Sharpe Ratio, https://doi.org/10.2139/ssrn.2460551
- Binance spot market data, https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints

## Next gate
1. Complete remaining branch history and exact release/runtime audit (read-only), including schema, schedule, worker heartbeat and historical research artifact coverage.
2. Capture immutable hashed raw dataset with venue/instrument/interval and ingestion receipt; obtain multi-regime H4 + D1 BTC/ETH/SOL futures with actual funding and variable settlement schedule validation, and separate spot datasets. Freeze new windows, hypotheses, comparisons and decision criteria before outcome inspection.
3. Extend existing research evaluator via compatible versioned regime dimensions and independent risk adapter, not replacement. Compare no-orchestrator and simple ensemble baselines. Add conservative execution model and risk exits; test gaps, fees, replay, no future leakage.
4. Paper eligibility only after sufficient independent evidence, preregistered sample, authenticated source and confirmed isolated worker/storage; no automatic strategy promotion or paid resources. Cost incurred in this increment: no new provisioned resource.
