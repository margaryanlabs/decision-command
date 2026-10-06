# VETO Intelligence / Decision Command — Market Cognition Audit

**Repository:** `margaryanlabs/decision-command`  
**Audited revision:** `main@98ec5f3196f53ed082c4b1b56344ebab60845047`  
**Date:** 2026-10-06  
**Scope:** VETO Intelligence / Decision Command. This document does not concern VETO Sport.

## Executive conclusion

VETO is already more than a market dashboard. Its strongest production property
is not prediction; it is governed abstention. The repository contains a real
canonical data plane, point-in-time feature lineage, deterministic admission,
portfolio and execution gates, paper/shadow order lifecycle, hierarchical kill
switches, immutable decisions and outcome resolution.

The current intellectual bottleneck is elsewhere: the system mostly converts
good observations into hand-weighted scores. Regime “probabilities”, crowding,
capital regime, integrity, confidence shrinkage and decision quality are useful
control indices, but most are not learned posterior probabilities, calibrated
hazards, causal estimates or empirically identified latent states. Several
advanced domains exist as typed modules or UI surfaces without enough live,
cross-venue, point-in-time evidence to make them a unified world model.

The next VETO should therefore not add another BUY/SELL model. It should build a
versioned **belief state** over market structure, explicitly measure evidence
dependence and ignorance, and make `NO TRADE` a first-class, calibrated action.

---

# PART A — What VETO is now

## Repository and runtime map

| Layer | Status | What is real now | Principal limitation |
|---|---|---|---|
| DATA | **PARTIAL** | Bybit public trades, L2 and liquidations; REST venue context; typed Binance/OKX/Coinbase/Deribit/Hyperliquid adapters; FRED, CoinGecko, CFTC/news and institutional boundaries | Bybit is the always-on primary path. Auxiliary venues and raw-history persistence are configuration-dependent. On-chain, options, DeFi and supply modules do not imply complete live coverage. |
| NORMALIZATION | **REAL** | Canonical envelopes, symbols, timestamps, quality/freshness metadata, provider registry and reconciliation | Point-in-time availability must be enforced consistently for every external provider and revision-prone macro series. |
| FEATURES | **PARTIAL** | Versioned feature definitions and lineage for returns, RV, ATR, spread, depth, impact, OFI/CVD, funding, OI, basis, liquidation and options surface | The live engine still wraps a substantial legacy feature bundle (`legacy-runtime-v80`); several registered features are not consistently fed to the canonical decision. |
| MARKET STATE | **PARTIAL** | Deterministic regime evidence, regime stability, capital regime and integrity/crowding summaries | Hand-built sigmoid scores are not Bayesian regime posteriors. No unified latent multi-scale state with learned transitions exists. |
| MODELS | **PARTIAL** | Core model ledger, external provider evidence, similarity, calibration hooks, unknown-unknown heuristics and disagreement policy | Disagreement does not correct for shared inputs/error correlation. OOD is primarily univariate z-score/correlation-gap detection. Causal, topology and learned network models are absent. |
| DECISION | **REAL** | Fail-closed admission; explicit VETO/WAIT/UNAVAILABLE semantics; expected edge must clear spread/slippage/buffer; immutable decision records | Public decisions deliberately remain neutral and do not grant execution authority. Manual weights and upstream score semantics limit statistical interpretability. |
| RISK | **REAL** | Portfolio caps, drawdown, concentration/correlation checks, event risk, capital governor, hierarchical kill switches | Quality depends on complete private account and cross-asset state; unavailable context correctly blocks, but production coverage must be monitored. |
| EXECUTION | **PARTIAL** | Fresh-book walking, slippage/fee estimates, route fragmentation, order lifecycle, reconciliation, partial-fill safety and paper transport | Live transport is intentionally disabled. Proxy capacity from volume/OI exists for planning and must never authorize real orders. |
| OUTCOME | **REAL / config-dependent** | Outcome worker, MFE/MAE, horizon resolution, counterfactuals, failure/correction and decision-quality records | Rich resolution and replay require ClickHouse raw/history availability. In degraded mode, learning coverage falls sharply. |
| LEARNING | **PARTIAL** | Research experiments, purged/embargoed walk-forward, shadow records and promotion vocabulary | No closed-loop model registry with selection-adjusted inference, conditional calibration and automatic rollback. Current research p-value proxy is explicitly heuristic. |

## Concrete data flow

```mermaid
flowchart TD
  A["Venue and external feeds"] --> B["Canonical events + freshness"]
  B --> C["Versioned and legacy features"]
  C --> D["Heuristic regimes + provider evidence"]
  D --> E["Fail-closed admission"]
  E --> F["Portfolio and execution gates"]
  F --> G["Paper / shadow lifecycle"]
  E --> H["Immutable decision ledger"]
  G --> I["Outcomes: MFE, MAE, fills"]
  H --> I
  I --> J["Research / calibration / corrections"]
```

## Component inventory

- **Frontend — REAL with legacy MOCK islands.** `/app` uses the newer
  decision-first workspace. Explicit unobserved/continuity states are a strong
  choice. Old `data/demo.ts`, `mock-moneyset.ts`, `risk-demo.ts`,
  `components/command/decision-command.tsx` and `live-decision-command.tsx`
  remain synthetic or demo-driven, but appear outside the current primary
  route. They are product/deletion debt, not evidence that the current `/app`
  is fake.
- **Backend worker — REAL.** `services/veto_intelligence` has collectors,
  scoring, admission, persistence, health, outcomes and guarded autonomy.
- **Database — REAL.** Supabase is the decision/control plane; ClickHouse is the
  analytical/raw plane. The system has explicit degraded behavior when the raw
  plane is absent.
- **Realtime — REAL/PARTIAL.** Primary Bybit WebSocket and book state are real;
  full cross-venue simultaneity depends on enabled auxiliary collectors and
  clock/freshness quality.
- **Options, macro, on-chain, DeFi, supply — PARTIAL.** The code has real types,
  adapters and engines, but not every domain is a production-grade live input
  to `_score_locked` for every asset and decision.
- **Similarity and counterfactual — REAL but early.** Similarity is currently a
  raw cosine blend of features and regime vectors with good anti-lookahead
  guards. It is not covariance-aware state memory. Counterfactual logic exists,
  but a learned decision-boundary map does not.
- **Trade bot — REAL paper/shadow; live MISSING by design.** The repository does
  not contain an armed production order transport. This is a safety property,
  not a defect to bypass.

---

# PART B — What is already strong technology

1. **Decision authority is separated from model opinion.** A provider score does
   not directly become an order.
2. **Fail-closed semantics are pervasive.** Stale evidence, time integrity,
   event risk, portfolio gaps and execution uncertainty can produce VETO or
   DECISION_UNAVAILABLE.
3. **Execution is modeled before permission.** Fresh L2 walking, expected
   slippage, fees, route fragmentation and order state exist beyond a cosmetic
   “liquidity score.”
4. **Outcome records are richer than PnL.** MFE, MAE, horizon, invalidation,
   counterfactual and correction concepts already provide the substrate for
   process-quality learning.
5. **Research is intentionally non-authoritative.** The existing offline
   experiment code uses temporal folds, purge/embargo, fold-local preprocessing
   and explicit costs.
6. **Safety is hierarchical.** Global, data, venue, strategy, asset and account
   kill-switch scopes are materially stronger than a single bot toggle.

# PART C — Where VETO remains primitive

1. Regime scores are deterministic feature formulas passed through a sigmoid;
   they are not filtered state probabilities from an HMM/switching dynamical
   system.
2. Crowding and market integrity are weighted heuristics without a documented
   out-of-sample probability interpretation.
3. Model consensus treats provider weights and directional dispersion, but not
   the covariance of historical forecast errors or shared feature lineage.
4. OOD detection does not yet model the joint state density, posterior surprise
   or conformal nonconformity of a multi-scale market state.
5. Similarity uses raw-vector cosine distance. Scale, covariance, missingness,
   path dependence and state-transition history are not represented.
6. Capital regime is a hand-built observable score, not a filtered global
   capital-flow state with delayed/asynchronous observations.
7. The system has no learned causal/lead-lag graph and no disciplined language
   for “predictive,” “interventional” and “contemporaneous” edges.
8. No production topology/RMT/entropy layer tests whether cross-asset structure
   is collapsing before ordinary correlation and volatility react.

# PART D — Sophisticated-looking surfaces without equivalent intelligence

| Surface | Classification | Why |
|---|---|---|
| Regime “probability” | **PARTIAL** | Bounded sigmoid state score; not a calibrated posterior or transition hazard. Rename in UI until calibration exists. |
| Confidence percent | **PARTIAL / potentially misleading** | Admission shrinks model confidence by calibration error and coverage, which is good, but the upstream number still needs a defined event and reliability curve. |
| Multi-model confirmation | **PARTIAL** | Five models with shared data may currently look stronger than one; effective independent evidence is missing. |
| Unknown-unknown detector | **PARTIAL** | Useful anomaly lead generator, not proof of novelty outside a joint training distribution. |
| Historical analog | **PARTIAL** | Strong lookahead controls; weak state metric and no path memory. |
| Legacy command/demo components | **MOCK (apparently non-primary)** | Synthetic sparks, positions and prose remain in source. They should be quarantined under an explicit demo boundary or removed after route verification. |
| Live bot | **MISSING intentionally** | Paper/shadow lifecycle exists; production order transport is disabled. Any UI language must preserve this distinction. |
| Causal market engine | **MISSING** | No causal discovery pipeline with confounder assumptions, stability selection and falsification. |
| Market topology | **MISSING** | No persistent homology, RMT spectrum or recurrence layer in production. |

# PART E — Critical data, risk and bot findings

## P0 findings

1. **Repository governance is weaker than runtime governance.** GitHub reports
   successful Railway/Vercel deployment statuses, but Actions runs at the audited
   revision and this audit branch terminate with `startup_failure` before any
   job starts. GitHub's run annotation states that recent account payments failed
   or the spending limit must be increased. `main` is also unprotected. A green
   deployment is not a substitute for required CI, review and branch protection.
2. **Probability semantics are unsafe.** Any UI label such as “87% confidence”
   is invalid unless it names the event, horizon, population, model version and
   out-of-sample calibration evidence. Heuristic bounded scores must be labelled
   “index,” “state strength” or “evidence coverage.”
3. **Source presence must not equal evidence coverage.** Admission coverage
   should be derived from observed, fresh, lineage-valid features rather than
   assuming that a domain is present because its fields exist with defaults.
4. **Proxy execution capacity is paper-only.** Volume/OI-derived capacity is a
   useful fallback for shadow planning, but cannot satisfy real-order depth or
   fill-probability requirements.
5. **Cross-venue and history degradation need explicit product state.** If
   ClickHouse or auxiliary feeds are unavailable, VETO must say which cognition
   layers are disabled, not merely reduce an opaque confidence number.

## Bot audit

The bot does not trade on `BUY_SCORE > X`. Current composition already requires
admission, allocation, route/execution and safety state. Paper/shadow autonomy
is gated by required data, regime stability, event risk, portfolio/equity,
strategy validation and execution estimates. Private-stream staleness,
reconciliation mismatch, duplicate/unknown fills, missing protection and venue
health can trip scoped kill switches.

Remaining work before any live transport:

- exactly-once client order IDs persisted before transport;
- crash/restart reconciliation proven against exchange truth;
- partial-fill stop protection and reduce-only invariants;
- concurrent order/reservation accounting across strategies;
- venue-specific rate-limit, clock-skew and ambiguous-ack handling;
- market-data/private-data split-brain detection;
- cross-asset marginal risk and correlated liquidation stress;
- human arming with expiring lease and two-step capital limit;
- disaster drills for gateway outage, duplicate execution and stale books;
- independent live-readiness review. No research metric can waive these gates.

---

# PART F — 25 additional proprietary research concepts

These are combinations to test, not claims of world-first invention.

1. **Belief Revision Velocity** — KL/Wasserstein change in the posterior belief
   state per unit of new evidence; separates a volatile market from a rapidly
   changing understanding of the market.
2. **Evidence Independence Quotient** — historical error-correlation and feature
   lineage adjusted amount of independent support.
3. **State Path Rarity** — likelihood of the complete recent state sequence,
   rather than only the terminal state.
4. **Liquidity Recovery Half-Life** — time for depth/spread/impact to recover
   after a standardized aggressive-flow shock.
5. **Adverse Selection Gradient** — change in post-fill markout as order size,
   venue and urgency increase.
6. **Cross-Venue Synchronization Fracture** — divergence after correcting for
   clock offset, quote latency and normal lead-lag.
7. **Decision Boundary Margin** — minimum plausible perturbation of observed
   evidence required to change the admissible action.
8. **Forecast Trust Surface** — empirical error as a function of regime,
   liquidity, horizon, novelty and evidence coverage.
9. **Outcome Conditionality Drift** — change in `P(outcome | decision DNA)` even
   when unconditional hit rate is stable.
10. **Information Elasticity** — price/volatility response per standardized unit
    of event surprise, conditioned on liquidity and positioning.
11. **Narrative Transmission Half-Life** — decay of incremental cross-asset
    response after a verified event enters different information channels.
12. **Collateral Contagion Load** — graph exposure to assets sharing collateral,
    liquidation venues or lending pools.
13. **Stablecoin Transmission Delay** — lag distribution from mint/burn/bridge/
    exchange transfer to venue liquidity and basis.
14. **Basis Carry Capacity** — capital and liquidity required to compress a basis
    dislocation, not merely the size of the basis.
15. **Dealer Hedge Instability Proxy** — sensitivity of estimated hedge flow to
    small spot/IV/time changes under incomplete options coverage.
16. **Entropy Compression Pre-Break** — abnormally low diversity of order-flow,
    cross-asset and model states preceding a structural discontinuity.
17. **Participation Diversity Index** — latent mixture diversity inferred from
    trade-size, inter-arrival, venue and aggressor distributions.
18. **Shock Absorption Half-Life** — time for cross-venue price impact to decay
    after a matched flow shock.
19. **Execution Regret** — realized implementation shortfall relative to the
    best feasible route known at decision time, not a hindsight-perfect route.
20. **Shadow Incremental Information** — conditional mutual information between
    a shadow metric and outcomes after conditioning on the current VETO decision.
21. **Evidence Redundancy Graph** — graph of shared raw sources, transformations,
    labels and correlated errors across models.
22. **Regime Survival Curve** — horizon-specific survival function for the
    current latent regime with competing transition destinations.
23. **Response Asymmetry Tensor** — different state responses to positive versus
    negative shocks of equal standardized magnitude.
24. **Cross-Horizon Fracture** — incompatibility of 30s, 5m, 1h, 4h, 1d and 1w
    beliefs after accounting for legitimate aggregation differences.
25. **Research Debt Index** — production influence weighted by unclosed evidence
    gaps: sample size, regime coverage, calibration age, data quality and
    unresolved hypothesis trials.

---

# PART G — Top 10 technology priorities

Scales are 0–10. `Compute` and `Overfit risk` are costs: higher is worse.

`Priority = .18 Value + .14 Novelty + .14 Feasibility + .12 Data + .10 Backtest + .16 Moat + .08(10-Compute) + .08(10-Overfit)`.

| Technology | Novelty | Value | Feas. | Data | Compute | Backtest | Moat | Overfit risk | Priority |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Evidence graph + independent-evidence quotient | 8 | 10 | 8 | 8 | 4 | 9 | 9 | 4 | **8.36** |
| Calibrated self-inhibition / Forecast Trust Surface | 8 | 10 | 8 | 8 | 4 | 9 | 9 | 5 | **8.28** |
| Liquidity cliff + recovery surface | 8 | 10 | 8 | 8 | 6 | 9 | 9 | 5 | **8.12** |
| Decision DNA + state-path memory | 8 | 9 | 8 | 9 | 5 | 9 | 9 | 6 | **8.10** |
| Structural tension + coherence geometry | 8 | 9 | 8 | 9 | 5 | 9 | 8 | 6 | **7.94** |
| Forced-flow/reflexivity state engine | 9 | 10 | 6 | 6 | 6 | 7 | 10 | 7 | **7.86** |
| Multi-scale switching belief state | 9 | 10 | 6 | 8 | 8 | 8 | 10 | 8 | **7.84** |
| Dynamic contagion/collateral graph | 9 | 9 | 6 | 7 | 7 | 7 | 9 | 7 | **7.48** |
| Causal lead-lag stability engine | 9 | 8 | 5 | 7 | 8 | 7 | 9 | 9 | **6.94** |
| Topology/RMT structural-break sentinel | 9 | 7 | 5 | 8 | 8 | 7 | 8 | 9 | **6.66** |

The first five are P1/P2 because they reuse existing data and decision records.
The last five require longer, synchronized histories and belong in research.

---

# PART H — Proposed VETO Intelligence architecture

The better representation is not a single flat vector. Use a **multi-scale,
graph-conditioned switching state-space model**:

\[
z_t^{(h)} = A_{r_t}^{(h)}z_{t-1}^{(h)} + B_{r_t}^{(h)}u_t + \eta_t^{(h)}
\]

\[
x_t^{(d,h)} = g_{d,h}(z_t^{(h)}, G_t, m_t^{(d,h)}) + \epsilon_t^{(d,h)}
\]

where `h` is horizon, `d` is evidence domain, `r_t` is a discrete regime,
`G_t` is the dynamic market/collateral graph, and `m` is an explicit missingness
and freshness mask. The belief state is:

\[
B_t=\{p(r_t,z_t,G_t\mid D_{0:t}),\ U_t,\ Q_t,\ E_t\}
\]

with uncertainty `U`, data quality `Q`, and evidence graph `E`. The original
`[L,V,D,P,C,M,O,F,I,U]` vector remains a useful observation schema, but it should
not be the world model: it loses posterior covariance, missingness, horizon,
topology and path memory.

```mermaid
flowchart TD
  A["Point-in-time evidence plane"] --> B["Domain encoders by horizon"]
  B --> C["Switching latent belief state"]
  B --> D["Dynamic market graph"]
  D --> C
  C --> E["Evidence and contradiction graph"]
  E --> F["Decision boundary + abstention"]
  F --> G["Portfolio and execution admission"]
  G --> H["Outcome and thesis resolution"]
  H --> I["Calibration + research registry"]
  I --> B
```

Incremental migration:

1. Preserve current collectors, canonical records, admission and execution.
2. Store a versioned state snapshot alongside each existing decision.
3. Calculate new geometry only in shadow.
4. Add calibrated transition and survival outputs; do not replace current
   regimes until they beat them out of sample.
5. Add evidence lineage/error covariance, then a graph-conditioned latent model.
6. Promotion changes one governed interface at a time and is reversible.

---

# PART I — Mathematical metrics and falsification plans

Every range below is a display/index range unless explicitly called a
probability. Index values require an empirical reference distribution before UI
thresholds are set.

## 1. VETO Structural Tension (VST)

- **Meaning/formula:** distance from a rolling, regime-conditional equilibrium:
  \(T_t=\sqrt{(x_t-\mu)'\Sigma_{shrink}^{-1}(x_t-\mu)/k}\). Compare shrinkage
  Mahalanobis against energy and sliced-Wasserstein distance in research.
- **Data:** standardized multi-domain state, missingness/freshness mask and prior
  regime; fitted only with observations available before `t`.
- **Period:** 5m, 1h, 4h and 1d models; equilibrium window selected inside each
  fold, never globally.
- **Normalization/range:** robust domain transforms, fold-local covariance;
  raw `[0,∞)`, display `T/(1+T)` in `[0,1)`.
- **Rise/fall/type:** rise means unusual joint structure; fall means re-entry
  into the learned support. Coincident, potentially leading for transition risk.
- **Falsification:** no incremental transition-hazard/tail-loss information over
  RV and max-z baselines across assets/regimes.
- **Backtest:** purged walk-forward; transition survival/log score, tail-event
  precision at fixed alert rate, block bootstrap and parameter stability.
- **False positives/latency:** legitimate structural innovation, provider change,
  sparse covariance; medium latency, unsuitable for sub-second control.
- **UI/bot:** “structure displaced” with domain contributions; shadow inhibition
  only until selective-risk improvement is calibrated.

## 2. Liquidity Fragility Surface (LFS)

- **Meaning/formula:** local convexity of the executable impact curve plus book
  recovery: \(LF(q)=\partial^2 I(q)/\partial q^2\), augmented by unfilled
  capacity and \(\tau_{recovery}\).
- **Data:** synchronized L2 books, trades, cancellations, order acknowledgements,
  venue rules and repeated post-shock snapshots.
- **Period:** event time; impact sizes expressed as portfolio bps and rolling
  ADV fractions; recovery over seconds/minutes.
- **Normalization/range:** notional normalized by target size/ADV; curvature
  compared with same venue/asset/session. Raw unbounded; empirical percentile
  `[0,1]` only after shadow calibration.
- **Rise/fall/type:** rise means the next unit of flow costs disproportionately
  more; fall means depth scales and replenishes. Coincident/short-leading.
- **Falsification:** fails to improve realized slippage, fill failure or cascade
  prediction over spread/depth/single-size impact.
- **Backtest:** event replay with latency, partial fills and venue outages;
  stratify by size and direction.
- **False positives/latency:** hidden liquidity, spoofing, snapshot gaps and fast
  replenishment; extremely latency-sensitive.
- **UI/bot:** size-impact curve and cliff marker; hard size reduction or VETO
  when fresh observed capacity is insufficient. Proxy volume/OI never suffices.

## 3. Reflexivity Gain Index (RGI)

- **Meaning/formula:** estimated closed-loop amplification from return to
  leverage/positioning/liquidations and back to return. For a local linear
  response matrix `J`, use the relevant loop gain and spectral radius
  \(RGI=\rho(J_{feedback})\); `>1` suggests locally unstable amplification.
- **Data:** price, OI, funding, basis, liquidation prints/maps, collateral,
  book impact and cross-venue timing.
- **Period:** seconds–5m for cascades, 1h for leverage build-up.
- **Normalization/range:** robust innovations; raw `[0,∞)` and keep the natural
  stability threshold `1`.
- **Rise/fall/type:** rising loop gain means self-reinforcing flow; falling means
  damping/absorption. Leading only if temporal ordering is stable.
- **Falsification:** estimated loop is unstable across folds or adds nothing to
  liquidation/volatility forecasts after depth and OI controls.
- **Backtest:** rolling local projections/VAR, impulse responses, Granger/PCMCI
  screening, event studies and cross-venue replication.
- **False positives/latency:** common news shock, stale OI, incomplete liquidation
  feed; high timing sensitivity.
- **UI/bot:** feedback-loop diagram; reduce size/leverage, shorten order lifetime
  and widen no-trade boundary when gain approaches instability.

## 4. Forced Flow Posterior (FFP)

- **Meaning/formula:** mixture attribution, not a raw score:
  \(p(c_t\mid y_t)\), `c` in information, liquidation, stop, gamma hedge,
  collateral, ETF/fund and basis unwind; observations include signed flow,
  price impact, OI/basis/IV changes and event surprise.
- **Data:** trade aggressor, liquidations, OI, options greeks/surface, flows,
  event timestamps and L2.
- **Period:** event-time 1s–1h with mechanism-specific decay.
- **Normalization/range:** calibrated posterior simplex only if labels/weak labels
  support reliability; otherwise expose likelihood ratios.
- **Rise/fall/type:** rising mechanical mass means move is increasingly flow-
  constrained; falling means information/other causes fit better. Coincident.
- **Falsification:** attribution cannot predict distinct unwind/recovery dynamics
  or fails placebo events.
- **Backtest:** labelled liquidation events, ETF windows, options expiries and
  event studies; hidden-state mixture with held-out log score.
- **False positives/latency:** correlated news and liquidations, incomplete
  options coverage, venue fragmentation; high latency sensitivity.
- **UI/bot:** show attribution with uncertainty; alter horizon/exit logic, never
  reverse direction solely from an unvalidated class.

## 5. VETO Cross-Market Coherence (VMC)

- **Meaning/formula:** conditional residual geometry:
  \(r_t=x_t-E[x_t\mid context,r_t]\),
  \(C_t=\sqrt{r_t'\Sigma_r^{-1}r_t/k}\).
- **Data:** spot/perp/options, liquidity, on-chain/flows, DXY/rates/equities/vol
  with true availability timestamps.
- **Period:** 5m, 1h, 4h, 1d; no forced aggregation into one label.
- **Normalization/range:** fold-local robust transform/covariance; raw `[0,∞)`,
  empirical tail percentile after calibration.
- **Rise/fall/type:** rise means the layers jointly violate their learned
  conditional relationship; fall means a coherent story. Coincident/leading for
  failure of continuation.
- **Falsification:** diagonal z-score sum is equally good or conditional
  relationships do not survive assets/regimes.
- **Backtest:** held-out continuation/reversal, transition and MAE outcomes;
  missing-layer and delayed-feed ablations.
- **False positives/latency:** real decoupling, macro vintage revisions and
  asynchronous closes; medium latency.
- **UI/bot:** “what does not confirm” with signed contributions; reduce confidence
  or enter review, not automatic contrarian trade.

## 6. Market Contradiction Matrix (MCM)

- **Meaning/formula:** pairwise standardized conditional residuals:
  \(C_{ij,t}=\left|s_i-\hat f_{i\mid j,context}(s_j)\right|/\hat\sigma_{ij}\),
  combined through a sparse residual graph rather than a sum.
- **Data:** all state domains plus learned relationship version and support count.
- **Period:** same multi-scale grid as VMC.
- **Normalization/range:** `[0,∞)` z-like residual; false-discovery-adjusted
  edge flags.
- **Rise/fall/type:** rising connected contradiction cluster is stronger than an
  isolated mismatch; falling means consistency. Coincident.
- **Falsification:** contradiction clusters are not stable, are explained by one
  common factor or have no incremental outcome information.
- **Backtest:** relationship-level walk-forward, stability selection, edge FDR,
  cluster-level outcome tests.
- **False positives/latency:** multiple comparisons, missing-not-at-random data,
  timestamp mismatch; medium/high depending on feed.
- **UI/bot:** interactive matrix and top contradiction path; blocks “multiple
  confirmations” if they are mutually inconsistent.

## 7. Reaction Surprise (RS)

- **Meaning/formula:** \(RS_t=(\Delta p_{obs}-E[\Delta p\mid event,state]) /
  \sigma_{pred}\), paired with observed flow and liquidity response.
- **Data:** deduplicated event identity, first-observed timestamp, event features,
  pre-event state, price/flow/book response.
- **Period:** event-specific 1m, 5m, 1h and 1d response curves.
- **Normalization/range:** predictive residual `(-∞,∞)` with conformal interval;
  do not use raw sentiment.
- **Rise/fall/type:** positive means stronger-than-expected reaction; negative
  means under-reaction or rejection. Coincident with possible leading absorption
  information.
- **Falsification:** residual has no stable relation to post-window continuation,
  reversal or thesis survival after liquidity controls.
- **Backtest:** strict event deduplication, embargo overlapping events, surprise
  baselines and conditional coverage tests.
- **False positives/latency:** leaked/anticipated news, wrong first timestamp,
  simultaneous events; highly latency-sensitive.
- **UI/bot:** “good news rejected” / “bad news absorbed,” interval and competing
  events; size only after confirmation.

## 8. Multi-Venue Absorption Tensor (MAT)

- **Meaning/formula:** regress price response on signed aggressive flow, depth,
  venue and horizon; absorption is a large negative residual in absolute impact:
  high flow with less movement than conditionally expected. Include decay and
  subsequent inventory release.
- **Data:** synchronized spot/perp trades and books, venue lead-lag, cancellations
  and liquidation flags.
- **Period:** 1s–5m event windows plus 30m release check.
- **Normalization/range:** standardized impact residual; directional signed
  score and empirical percentile.
- **Rise/fall/type:** high positive buy/sell absorption means opposing passive
  liquidity is unusually effective; decay means capacity is exhausted or flow
  normalized. Coincident/short-leading.
- **Falsification:** no repeatable post-absorption asymmetry after controlling for
  spread, volatility and hidden common events.
- **Backtest:** matched flow shocks, venue holdouts, latency replay and subsequent
  breakout/reversal distribution.
- **False positives/latency:** iceberg/hidden liquidity, feed loss, internalized
  flow, spoofing; sub-second sensitivity.
- **UI/bot:** show which venue/horizon absorbs and whether absorption persists;
  avoid crossing an absorbing book blindly.

## 9. Regime Transition Hazard (RTH)

- **Meaning/formula:** competing-risks survival model:
  \(h_{r\to j}(t+h\mid B_t)\), with
  \(P(R_{t+h}\ne r)=1-S_r(h)\). This is different from current regime strength.
- **Data:** versioned regime labels/latent posterior, duration, state velocity,
  tension, contradictions, event calendar and quality mask.
- **Period:** horizon-specific 5m–1d survival curves.
- **Normalization/range:** calibrated probability `[0,1]` only after time-dependent
  Brier/log score and coverage validation.
- **Rise/fall/type:** rise means current state is less likely to survive the
  horizon; fall means persistence. Leading.
- **Falsification:** survival model fails calibration or does not beat duration-
  only and current-separation baselines.
- **Backtest:** rolling-origin competing-risk evaluation; integrated Brier score,
  calibration-in-the-large and regime/asset holdouts.
- **False positives/latency:** arbitrary regime labels and censoring; low/medium
  latency.
- **UI/bot:** regime survival curve and likely destination; shorten horizon,
  reduce size or WAIT near unstable boundaries.

## 10. Regime Instability Index (RII)

- **Meaning/formula:** keep components separate, then learn an inhibition model:
  posterior entropy, transition hazard, latent-state velocity, evidence conflict
  and parameter uncertainty. Do not sum them as probabilities.
- **Data:** filtered posterior, transition model, state innovations, evidence
  graph and model ensemble.
- **Period:** updated each decision; multi-horizon output.
- **Normalization/range:** components `[0,1]`; aggregate quadratic burden/index
  until a labelled probability is calibrated.
- **Rise/fall/type:** rise means label identity is unreliable or short-lived;
  fall means stable, separated evidence. Leading/coincident.
- **Falsification:** aggregate adds nothing over transition hazard alone or is
  unstable under reasonable state-model variants.
- **Backtest:** selective-risk curves, transition lead time, false alarm burden
  and ablation.
- **False positives/latency:** benign mixed regimes, posterior misspecification;
  low/medium latency.
- **UI/bot:** show “state uncertain” separately from “state bearish”; only
  stability can restore normal size.

## Uncertainty decomposition

The proposed arithmetic sum
`U_aleatoric + U_epistemic + U_data + U_regime + U_execution` is not generally
mathematically valid: the terms overlap, use different sample spaces and are not
mutually exclusive probabilities.

Use a structured budget:

\[
U_t=\{p(y\mid x,D),\ Var_D[E(y\mid\theta)],\ Q_{data},\
p(r_{t+h}\ne r_t),\ C_{exec}\}
\]

and expose each component. For ranking self-inhibition only, a dependence-aware
quadratic burden is acceptable:

\[
B_U=\sqrt{(w\odot u)'R_U(w\odot u)}
\]

followed by a clearly labelled bounded index. Aleatoric comes from the posterior
predictive distribution; epistemic from bootstrap/Bayesian/deep-ensemble spread;
data from freshness/missingness/source reliability; regime from survival/posterior
entropy; execution from cost/fill uncertainty. Conformal intervals require
time-series/non-exchangeable coverage tests, not a generic split-conformal claim.

## Model disagreement and independent evidence

Let `R_e` be error correlation estimated on resolved, overlapping, out-of-sample
forecasts. Then:

\[
N_{eff}=\frac{(\sum_i w_i)^2}{w'R_e w}
\]

Five equal independent models yield `5`; five perfectly correlated models yield
`1`. Add a lineage graph penalty when the overlap sample is too short. The
decision output should report direction, disagreement, `N_eff`, model coverage,
error-correlation age and unresolved model versions. Never convert agreement
directly to confidence.

## Entropy family

- **Price entropy:** permutation entropy of robust returns by horizon.
- **Order-flow entropy:** conditional entropy of aggressor/sign/size sequences.
- **Cross-asset entropy:** effective rank of the cleaned correlation spectrum.
- **Regime entropy:** posterior entropy over state/regime hypotheses.
- **Model entropy:** entropy of calibrated outcome distributions, corrected for
  model error dependence.

Both extremes matter: high entropy can mean disorder/ignorance; abnormally low
cross-asset or participant entropy can mean one crowded mode and break risk.

## Alpha decay

For signal `s`, estimate conditional information coefficient or net expectancy
by lag and fit a monotone survival/decay curve only if supported:

\[
AD_s(h)=\frac{E[net\ edge_{t+h}\mid s_t]}{E[net\ edge_t\mid s_t]},\quad
h_{1/2}=\inf\{h:AD_s(h)\le .5\}
\]

The displayed signal must carry `observed_at`, `estimated half-life`, and
`remaining useful life`. If current age exceeds the validated useful horizon,
the bot treats the edge as zero, not as a weaker decorative signal.

## Dynamic network and topology

- Build a rolling sparse partial-correlation graph as the interpretable
  contemporaneous baseline.
- Build a lagged predictive graph with VAR/Granger and PCMCI+ candidates;
  label it **predictive**, not causal, unless assumptions and interventions
  justify stronger language.
- `Systemic Coupling`: effective-rank loss of the cleaned correlation matrix.
- `Contagion Pressure`: centrality-weighted shock propagation under current
  liquidity/collateral capacities.
- `Shock Transmission`: impulse-response mass from node `i` to `j`.
- Use random-matrix filtering before interpreting correlation eigenmodes.
- TDA/persistent homology is P3: it may detect changes in loops/components of a
  rolling distance graph, but computation, parameter multiplicity and weak
  financial labels make it unsuitable for direct trading authority.

---

# PART J — Trade bot upgrade plan

The future action is a constrained policy, not a threshold:

\[
a_t^*=\arg\max_{a\in\{WAIT,ENTER,REDUCE,EXIT\}}
E[U(W_{t+h},a)\mid B_t]
\]

subject to hard safety, data, portfolio and execution constraints. Net edge is a
distribution:

\[
E_{net}=E[R]-E[C_{spread}+C_{slip}+C_{impact}+C_{fee}+C_{latency}]
\]

with downside quantile/CVaR of both return and cost. Promotion sequence:

1. Keep all existing hard gates.
2. Add explicit feature/domain observability masks to coverage.
3. Add shadow self-inhibition and selective-risk evaluation.
4. Replace scalar cost with size-conditioned cost/fill distributions.
5. Add portfolio marginal CVaR and collateral-contagion stress.
6. Add decision-boundary margin and counterfactual invalidation map.
7. Permit only paper sizing from new metrics after validation.
8. Require separate live-readiness and transport review; research promotion does
   not imply live execution permission.

`NO_TRADE` should eventually be calibrated as an abstention policy: minimize
selective risk subject to useful coverage, rather than maximize the number of
trades. Causes remain explicit: data, OOD, transition, disagreement, liquidity,
event, portfolio, model health and net-edge failure.

---

# PART K — UX and VETO language

The main screen should answer eight questions with one belief narrative:

1. **What is happening?** Multi-horizon state, not one BUY/SELL badge.
2. **Why?** Evidence graph with independent support and contradictions.
3. **What changed?** Belief-revision velocity and state deltas.
4. **What is unusual?** Structural tension, OOD and historical support.
5. **Where is risk?** Liquidity cliff, feedback loops and network transmission.
6. **What invalidates the view?** Decision-boundary map with observable
   thresholds and event time.
7. **What does VETO not know?** Missing/stale domains, interval width,
   calibration age and model-version gaps.
8. **What next?** A watch list of evidence that can confirm, contradict or
   invalidate the thesis.

Use mathematically defined language:

- `STRUCTURALLY COHERENT`: low conditional residual distance.
- `DISLOCATED`: high tension with sufficient data quality.
- `FEEDBACK-AMPLIFIED`: estimated loop gain materially elevated.
- `ABSORBING`: impact lower than conditionally expected under large flow.
- `LIQUIDITY CLIFF`: positive impact curvature/capacity failure near target size.
- `TRANSITION-EXPOSED`: regime survival probability below validated threshold.
- `EVIDENCE-CONFLICTED`: connected contradiction cluster.
- `OUT-OF-SUPPORT`: joint nonconformity exceeds calibrated training support.
- `NO DECISION`: evidence is insufficient; this is not neutral market opinion.

Do not show a probability-looking percentage for an index. Display `index`,
`percentile vs reference`, `coverage`, or a calibrated probability with its
event and horizon.

---

# PART L — Research, backtesting and promotion

The new `/research` boundary requires hypothesis, formula, point-in-time dataset,
baseline, experiment, result, confidence, failure modes and status. Rejected
experiments remain recorded.

Minimum validation:

- purged/embargoed walk-forward and asset/venue/regime holdouts;
- all preprocessing fitted within the training fold;
- fees, spread, impact, latency, fills and signal age;
- historical data vintages and `available_at` joins;
- parameter sensitivity and simpler-model comparison;
- Benjamini-Hochberg FDR by declared hypothesis family;
- block-bootstrap White Reality Check / SPA where policies are selected;
- Probabilistic and Deflated Sharpe Ratio for selected return streams;
- calibration: Brier/log score, reliability curves, ECE only as a supplement,
  conditional coverage and interval score;
- complete trial ledger to expose researcher degrees of freedom;
- shadow prequential evaluation before any influence.

Promotion requires stable incremental information, not merely a positive PnL
backtest. A candidate must improve at least one governed objective—calibration,
tail risk, transition lead time, execution regret or selective risk—without
unacceptable degradation elsewhere.

---

# PART M — P0 / P1 / P2 / P3 roadmap

## P0 — Trust and safety

- Protect `main`; require review and both frontend/Python CI before deployment.
- Restore GitHub Actions billing/spending capacity: current runs fail at startup
  before typecheck, build or Python tests can execute.
- Audit every displayed `%` and rename uncalibrated probabilities to indices.
- Derive domain coverage from fresh observed lineage, never default fields.
- Assert proxy liquidity/capacity cannot enter a live transport path.
- Expose explicit degraded cognition layers when history/venues/providers fail.
- Quarantine or remove legacy demo components after route/import verification.

## P1 — Intelligence upgrade now

- Persist a versioned, multi-horizon state snapshot with every decision.
- Shadow structural tension, coherence break, liquidity fragility and effective
  independent evidence.
- Add model error-correlation ledger and feature-lineage redundancy graph.
- Add regime survival and state transition records without replacing current
  production regimes.
- Upgrade analog distance to robust standardized/covariance-aware state and add
  MFE/MAE/time-to-resolution distributions.
- Build evidence graph and decision-boundary explanation from existing facts.

## P2 — Proprietary research

- Forced-flow/reflexivity mixture and liquidation cascade distribution.
- Forecast Trust Surface and calibrated abstention.
- Decision DNA/path memory and outcome conditionality drift.
- Dynamic sparse market/collateral network.
- Multi-venue absorption and liquidity recovery.
- Alpha decay and signal remaining-life governance.

## P3 — Frontier research

- Switching nonlinear state-space/world model.
- PCMCI+/transfer-entropy lead-lag stability with explicit causal caveats.
- RMT correlation cleaning and spectral early-warning sentinels.
- Persistent homology/recurrence topology.
- Graph neural state encoder only after the simpler dynamic graph is proven.

---

# PART N — Safe changes implemented now

The first implementation is intentionally isolated:

- `market_cognition.py`: shrinkage-Mahalanobis structural tension,
  covariance-aware coherence break, error-correlation-adjusted effective
  evidence, nonlinear liquidity fragility, dependence-aware uncertainty burden
  and a shadow-only no-trade assessment.
- `test_market_cognition.py`: production-authority boundary and mathematical/
  fail-closed behavior tests.
- `/research`: explicit lifecycle and machine-readable hypothesis manifest.

These functions are not imported by the production engine, admission, allocation,
routing or execution code. `PRODUCTION_DECISION_AUTHORITY` is `False`, and the
no-trade result can only say `ELIGIBLE_FOR_SHADOW`, never authorize an order.

---

# Adversarial review

The strongest proposed ideas can still fail:

- **Structural tension** may be a complicated volatility score. It must beat RV
  and max-z after regime conditioning.
- **Coherence** may rediscover a hidden dollar/liquidity factor. Residualize and
  compare with a one-factor baseline.
- **Reflexivity** may confuse common news with feedback. Require temporal order,
  placebo events and cross-venue replication.
- **OOD** may mostly detect provider/schema changes. Data lineage incidents must
  be classified before market novelty.
- **Evidence graphs** can create persuasive stories without incremental
  information. Score forecasts before explanations are revealed.
- **Topology** has many researcher degrees of freedom. Pre-register filtration,
  window and target; compare against spectral and volatility baselines.
- **Causal discovery** cannot remove unobserved confounding by naming an edge.
  Default language is predictive lead-lag.
- **Decision DNA** can cherry-pick analogs. Neighbour count, distance and outcome
  horizon must be frozen before the query.
- **Self-inhibition** can look safe by never trading. Evaluate selective risk at
  matched coverage and the opportunity cost of abstention.

# Final answer

What can VETO know that a trader, TradingView, generic AI assistant or standard
dashboard usually does not? Not merely more indicators. It can maintain a
point-in-time, multi-horizon belief about the *joint* financial system; know how
independent its evidence really is; detect when price, leverage, liquidity,
options, macro and flows violate their normal conditional relationships; estimate
whether a move is mechanically forced; quantify executable capacity for this
portfolio now; remember how complete state paths—not candle shapes—resolved; and
state exactly why its own decision is not trustworthy.

The five most defensible 3–5 year moat candidates are:

1. **Versioned probabilistic market world model** with multi-scale latent state
   and explicit missingness/freshness.
2. **Evidence graph plus independent-evidence accounting**, tied to immutable
   forecasts and resolved error correlation.
3. **Liquidity/reflexivity/forced-flow engine** built from synchronized venue,
   derivatives and execution data.
4. **Decision DNA and path-memory outcome graph**, learning conditional outcomes,
   thesis survival and optimal abstention from VETO’s own history.
5. **Forecast Trust Surface and calibrated self-inhibition**, so the system knows
   where it is competent, where it is OOD, and when doing nothing is the highest-
   quality decision.

The moat is the accumulated, point-in-time evidence/outcome graph and its
governed learning loop—not any single formula.

## Research references

- Bailey & López de Prado, *The Deflated Sharpe Ratio* (2014).
- Runge, *Discovering contemporaneous and lagged causal relations in
  autocorrelated nonlinear time series datasets* (PCMCI+, UAI 2020).
- Gibbs & Candès, *Conformal Inference for Online Prediction with Arbitrary
  Distribution Shifts* (JMLR 2024).
- Oliveira et al., *Split Conformal Prediction and Non-Exchangeable Data*
  (JMLR 2024).
- Retzlaff et al., *Testing Marginal and Conditional Coverage in Conformal
  Prediction for Non-Stationary Time Series via VaR Backtesting* (PMLR 2025).
- Gidea & Katz, *Topological Data Analysis of Financial Time Series: Landscapes
  of Crashes* (2017); treat as experimental evidence, not production proof.
