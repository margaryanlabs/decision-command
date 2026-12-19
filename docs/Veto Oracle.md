# VETO ORACLE — GENESIS 2027
## Definitive Product, Mathematical Research & Experience Master Plan
2026-12-19 | Markarian Technologies | Target specification, not implemented or validated performance.

### OR00 — Recovery and authority
Read VETO_GENESIS_2027.md, VETO_DECISION_NETWORK_V100.md, Veto Terminal.md, Veto AI.md, Veto Atlas.md, Veto Today.md, Veto Sentinel.md, Veto Helix Private.md, Veto Helix Genesis.md, Veto Helix Hedge.md, Veto Integration.md, Veto Commercial.md, Veto Experience.md, VETO_GENESIS_VISUAL_EXECUTION_STANDARD.md and SUPERIOR plans. Inspect earliest ORACLE history, current source, active PRs, deployed SHA, tests, data rights and actual runtime. V100 documents canonical.py, regime.py, pretrade_engine.py, trigger_engine.py, decision_object.py, decision_repository.py, outcome_worker.py, historical.py, performance.py and V80 firewall; verify rather than assume operational. Map reuse/gaps to existing registry. No duplicate core, service, database or conflicting migration. Preserve R00–R09. Acceptance: evidence-linked inventory and next safe task.

### OR01 — Product thesis
ORACLE is the first-class human decision intelligence workspace, not a bot, indicator catalog or LLM signal generator. HELIX owns strategy research, adaptive algorithmic trading and paper experiments; ATLAS owns data, SENTINEL independent risk, VETO AI explanation (PULSE/CORE/APEX/SIGMA), Financial Memory consented personal learning. One canonical decision object across TODAY, ORACLE, TERMINAL and AI. User executes manually elsewhere. No exchange write permissions, real orders, paid infrastructure or automatic promotion. Success is improved net risk-adjusted decision quality versus matched baselines, not activity or promised profit.

### OR02 — Information architecture
Desktop primary ORACLE navigation beside Terminal/AI/HELIX; reconcile existing nav without deleting products. Mobile prominent ORACLE access within responsive nav, Fold dual pane when width permits. Three spaces Discover (ranked opportunities and watchlist), Trade (active instrument and position lifecycle), Evolve (journal and personal evidence). Track Record accessible from all three and public landing. TODAY compact radar; Terminal optional overlay and dock; VETO AI deep explanation. Deep links carry instrument, venue, horizon, decision ID and as-of time; back restores state. Acceptance: novice finds an opportunity, opens chart, explains invalidation, returns without losing context in usability test.

### OR03 — First experience
Guest rights-cleared historical replay or clearly marked synthetic demo, no fake live. Default simple view: market state, strongest eligible opportunities, watchlist, next actionable condition. Progressive onboarding optional asset selection, spot/perpetual, horizon, risk preference, account currency, optional capital. No forced account balance or repeated questionnaire. Persist settings per user, reset/export/delete. Empty, stale, offline, unavailable and no-edge states explicit. No countdown urgency or profit promises.

### OR04 — Discover
Scan eligible universe with coverage, timestamp, freshness and cost budgets. Rank by validated net utility, uncertainty, liquidity, horizon, correlation and eligibility, not raw score. Separate developing, confirmed, invalidated, expired and unavailable. Explain why ranked, why excluded, next trigger, horizon and model version. Filter watchlist, venue, instrument, horizon and direction. Dedup same correlated opportunity; show exposure overlap. Acceptance: deterministic ranking, no stale confirmed cards, no duplicate notifications.

### OR05 — Trade workspace
Compact decision header, chart, conditional plan, evidence/counterevidence, risk, expiry, position status, journal. Progressive detail, not wall of metrics. One click open Terminal with same decision; optional chart layers entry/trigger/target/invalidation, observed vs hypothetical, stable time-price anchors, collision avoidance, undo, user control. No invented price targets or future candle path presented as forecast certainty. Desktop dock, mobile bottom sheet, Fold chart/detail split. Acceptance: same decision ID/version everywhere, resize preserves drawings and selected asset.

### OR06 — Decision lifecycle
UI discovery/watch/ready/entry/manage/warning/exit/review are presentation lifecycle, not new conflicting core states. Preserve ENTER/WAIT/REDUCE/EXIT/VETO/DECISION_UNAVAILABLE; direction and action parameters separate; HOLD is presentation of existing maintain semantics only if contract supports it. Explicit valid_until, trigger, evidence snapshot, model version, status and reason. Expire/recompute on material change; never silently rewrite past decisions. WAIT states next computable condition or no edge, not arbitrary forced trades. Protective exits separately governed. Acceptance: transition matrix, stale/replay/concurrency/idempotency tests.

### OR07 — Data and timing
ATLAS canonical venue/instrument/contract, quote currency, event time, availability time, sequence, source, rights, quality, feature version. Begin BTC/ETH with authorized history and realistic venue costs; expand only after eligibility. Closed bars vs provisional distinct. No future information, survivorship bias, backfilled release leakage or cross-venue price substitution. Missing funding/book/fees => unavailable for dependent model. Historical coverage manifest, gaps, duplicates, clock drift, snapshot hash. Acceptance: replay produces identical decisions for identical inputs.

### OR08 — Baseline models
Start with simple trend, breakout and mean reversion; pre-register formulas, features, parameters, horizons and costs. Trend: volatility-normalized moving-average slope and momentum; breakout: prior closed-bar range and volatility-normalized threshold; reversion: robust standardized deviation and regime filter. Candidate models, not validated alpha. Compare no trade, buy/hold where appropriate, simple fixed rules and current V80. Add liquidity, momentum, volatility, reversal and cross-asset models only when incremental value measured. Avoid treating correlated features as independent evidence.

### OR09 — Probabilistic forecasting
Estimate distribution of net outcomes conditional on as-of state and action, including adverse excursion, target/stop ordering and time to resolution. Define labels before testing, censor unresolved cases, handle overlapping horizons. Binary simplified EV=pG-(1-p)L-C only for fixed payoff assumptions; otherwise integrate full payoff distribution. Calibration on train/validation only (logistic/isotonic if supported), Brier/log loss, reliability diagrams, sample sizes and uncertainty. Evidence confidence is not probability of profit. Suppress unsupported probabilities. Compare naive base rate.

### OR10 — Regime and META engine
Start interpretable volatility/trend/liquidity regime with hysteresis; compare HMM, Bayesian filters and Kalman candidates only after baseline. Model selection/ensemble weights trained on past-only validation, shrink toward simple baseline, account for covariance, regime uncertainty, turnover and drift. Candidate weight rule proportional to exp(-eta * past validation loss), normalized with caps and minimum support; tune eta on training only. Never weight using unresolved future outcomes. Compare ensemble vs each model and static ensemble. Abstain when data/model support fails. No automatic production promotion.

### OR11 — Decision optimization
Evaluate feasible actions including no new trade, long/short where eligible, maintain/reduce/exit for known positions. Candidate objective J(a)=E[net return]-lambda*CVaR_alpha(loss)-gamma*model uncertainty, with consistent units and explicit horizon. Optimize subject to independent risk, costs, exposure, liquidity, venue constraints and user limits. Conservative default; Balanced and Aggressive alter approved utility/risk budgets, not data quality or hard safety gates. Separate horizon from risk preference. Require positive supported net edge for new risk; do not force activity. Show marginal value vs no action and sensitivity. Acceptance: numerical reference, boundary and infeasible-case tests.

### OR12 — Micro Capital and futures
Evaluate account-size scenarios 100/200/500/2000/10000 USD as research fixtures, not recommendations. Model minimum order, tick/lot, fees, spread, funding, slippage, margin tiers, mark price, maintenance margin, liquidation and cross/isolated differences using verified venue rules. Position sizing based on loss budget and adverse fills; stop not guaranteed. Do not recommend higher leverage merely because capital is small. Report net dollars, feasibility, stress loss, liquidation distance and uncertainty. Aggressive mode initially paper/shadow until separate evidence and legal admission. No default leverage prescription.

### OR13 — Timing and manual execution
Model realistic decision-to-notification-to-human-fill delays, missed entries, partial fills, gaps and adverse selection. Evaluate 0/5/30/60/120-second delay fixtures where data resolution supports; do not infer intrabar ordering from OHLC. Recompute if entry zone missed, do not chase. Separate observed market price from executable quote. Show trigger, expiry and next condition. Acceptance: deterministic event replay and delay sensitivity.

### OR14 — Position companion
Manual entry of actual venue, contract, side, size, entry, margin and optional protective orders; read-only exchange import later with consent and least privilege. Distinguish actual, hypothetical and paper. Monitor thesis decay, adverse move, changed costs, concentration and risk. Compare maintain/reduce/exit/hedge via shared HELIX HEDGE where supported. Do not imply monitoring protects account from liquidation or automatically executes exits. Stale position data prominently visible. Acceptance: reconciliation and unknown-position cases.

### OR15 — Independent SENTINEL
Keep existing V80 admission and SENTINEL risk contract separate from alpha. No profile, subscription, founder or model can bypass hard gates. Risk includes tail loss, concentration, leverage, liquidation, event, liquidity, quality and portfolio exposure. Fail closed for new risk; protective actions separately assessed. Show precise reasons and safe alternatives where supported. Test stale data, extreme gaps, negative equity, invalid contracts, correlated exposure and unavailable venue rules.

### OR16 — Scientific validation
Pre-register dataset, hypotheses, metrics, costs, split and stopping rule. Chronological train/validation/locked holdout, walk-forward with purge/embargo where labels overlap; never tune on holdout. Compare matched dates, capital, costs, risk and execution. Dependence-aware bootstrap intervals, multiple testing correction, parameter stability, regime breakdown, stress costs and delays. Report net return, drawdown, expected shortfall, turnover, PF, calibration, coverage, abstention, false positives, missed opportunities, sample size and uncertainty. Independent challenger reproduces ledger. Negative results retained. No superiority claim without evidence; insufficient data => blocked.

### OR17 — Public Track Record
Append-only decision and outcome records with original timestamps, versions, horizon, expiry, costs, corrections linked to originals. Publish all eligible public model decisions, including WAIT/VETO and losses, separate paper/backtest/forward and model/profile cohorts. Predefine inclusion and outcome rules; distinguish hypothetical fills from actual trades, no cherry-picking or user private data. Signed or hashed manifests and independently reproducible summaries where rights permit; do not claim tamper-proof without verified controls. Report coverage and missing outcomes. Public transparency is a product feature, not guarantee.

### OR18 — Evolve and Trading DNA
Reuse Financial Memory/journal with opt-in. Analyze actual user behavior separately from model performance: adherence, costs, timing, position size, regime, repeated entries, sample support. No arbitrary psychological labels, causal claims or manipulation. Show observations with denominator, uncertainty and editable annotations. Compare user baseline vs assisted decisions using prospective study with consent; account for selection bias. Export/delete personal data; no public leakage.

### OR19 — Alerts
Server-side bounded monitoring independent of open browser if infrastructure supports. Watchlist and decision-specific subscriptions; meaningful transitions only, dedup, quiet hours, rate limits, delivery status, expiry and deep link. Critical risk notices not paywalled; no fake delivery or stale actionable alert. PWA/in-app first, Telegram/email only after verified consent and delivery. No urgency gamification.

### OR20 — VETO AI integration
Public name VETO AI, modes PULSE/CORE/APEX/SIGMA per existing plan. Preserve original Astra visual identity internally, NO GOLD in AI. Typed tools read decision/evidence/risk/position context with rights and timestamps; LLM explains deterministic results, never fabricates probability, target or execution. Ask why, what changes decision, compare alternatives, show calculations. Budgeted calls, cached deterministic results, no LLM per market tick.

### OR21 — Visual identity
Obsidian #09090B, Carbon #151519, Platinum #F5F5F6, Titanium #8E9098, sparse Champagne Gold #C5AC75. Semantic emerald/ruby/amber for states; blue only informational, never full ORACLE identity. Recover actual approved tokens; no unauthorized rebrand or landing change. Dark/light/system, EN/RU, accessible contrast, keyboard and screen reader. Institutional luxury, restrained typography, no decorative gold overload. Actual screenshots required.

### OR22 — Emotional experience and motion
Signature Decision Reveal: real data acquisition/evaluation stages, progressive evidence and chart zones, final decision with clear reason and expiry. Animate only actual state changes, not simulated thinking. Calm waiting, precise confirmation, neutral loss review; no confetti, casino sounds, flashing urgency or dopamine loops. Reduced motion, skip animation, interruptible transitions, no delay to critical risk. Target measured smoothness using existing rendering plan. Emotional promise: clarity, control, trust, not guaranteed profit.

### OR23 — Responsive and accessibility
Desktop multi-pane, tablet adaptive dock, mobile chart-first bottom sheet, Fold cover/unfold continuity based on actual viewport. Preserve scroll, selected instrument, decision, drawings and draft position across resize. Touch targets >=44px where practical, keyboard navigation, WCAG AA target, no color-only status. Browser tests plus physical Fold when available; report unavailable hardware. Performance targets per master; measure p95 gesture latency and frame pacing, no fake benchmarks.

### OR24 — Architecture and operations
Reuse existing workers, Supabase/Postgres control, ClickHouse analytical plane and SYNAPSE contracts after audit. Canonical decision passport, versioned events, idempotent persistence/outbox, bounded queues, cancellation, retries, backpressure, stale rejection, audit logs and tenant isolation. Shared market scan cache by venue/horizon/model version; personalize only necessary risk layer. No new paid service without approval. Cost per scan/decision/user, latency, coverage, uptime and failures observable. Additive migrations, backup, shadow, feature flags, rollback.

### OR25 — Commercial admission
Existing Free/Plus/Pro/Research/HELIX prices unchanged. Proposed Free public record and limited radar; Plus selected assets; Pro full manual companion; Research model evidence; HELIX strategy research. Exact entitlements after cost and demand validation, no safety paywall. Legal review of personalized recommendations, derivatives promotion, data rights and jurisdictions before public actionable release. No marketing guarantee or claim of uniqueness without competitor/task benchmark. No sale of unavailable capabilities.

### OR26 — User value experiments
Recruit consented test cohort only with founder-approved outreach. Test comprehension, time to identify conditions, risk understanding, decision quality, delayed manual execution, retention and willingness to pay. Compare ORACLE vs chart-only and current workflow; no financial inducement to take trades. Predefine sample and outcomes, report uncertainty. Product-market fit is empirical, not 100% adoption promise.

### OR27 — Delivery gates and execution order
R00 audit/recovery and reuse matrix; R01 canonical contracts and risk; R02–R03 isolated UI shell, chart overlay and AI explanation using clearly marked fixtures; R04 authorized BTC/ETH history and baseline experiments; R04–R05 minimum quant proof, forward shadow, manual-delay simulation and public record prototype. Commercial foundation may launch without unvalidated actionable ORACLE; enable only validated/legal scope. R06 expand models, profiles, Evolve and monitoring; R07 HELIX adaptive research and hedge integration; R09 institutional feasibility later. Do not reorder unrelated active releases. Each task records owner, branch/PR, commit, tests, screenshot, review SHA, blocker and next action in existing execution registry.

### OR28 — Acceptance and handoff
Hard gates: deterministic reference math, data rights/PIT, no leakage, risk independence, reproducible ledger, uncertainty/calibration, forward shadow evidence, legal review, auth/RLS, cost budget, accessibility, responsive screenshots, measured latency, rollback. No arbitrary 10/10. First execution: inspect current code/history and active branches, report baseline, implement highest-priority safe unblocked task in bounded batches. Do not claim live deployment or completed algorithms from this document. No application code, infrastructure, charges or real trades authorized by saving plan.
