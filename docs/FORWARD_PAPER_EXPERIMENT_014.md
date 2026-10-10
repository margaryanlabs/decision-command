# VETO Financial Frontier / Forward Paper 014

**Implementation status (10 October 2026):** the read-only, virtual-account-only server sampling worker is running on the existing VETO Railway service and the first BTC experiment `VETO_BTC_FWD_20261010_01` is publicly published (opt-in). This is NOT real trading, a verified trading edge, exchange-signed market data, or a guarantee of uptime. The separate historical simulator PR #466 is still a draft and is NOT a deployment dependency. Forward worker baseline was merged via PR #479, public UI PR #480 and source-observability PR #484. Research runtime RLS was corrected via PR #483 and site visibility via PR #485. Public views never invent records while DB sampling is absent.

## Historical rollout checklist — 10 October 2026 (archived checkpoints; see current status above)

- **DB: installed**, VETO Supabase production project `veto-decision-command-production` (`iabqsmenoiksrnyoxabz`). The script was first syntax-checked in a rolled-back transaction, then applied as the additive named migration `veto_research_forward_paper_014`.
- **Public RPC hardening: installed** via `veto_research_forward_public_rpc_hardening`. The public `public.veto_research_forward_public_snapshot()` endpoint is now `SECURITY INVOKER`; privileged aggregation resides in a new `veto_forward_projection` internal schema (not Data API exposed). Verified using `SET LOCAL ROLE anon`: safe `NULL` result and no public runs. The internal unexposed definer function alone reads the private ledger.
- **Railway provenance:** existing active VETO worker service `veto-intelligence` in Railway project `VETO Intelligence` is sourced from `margaryanlabs/decision-command` branch `main`, startup module `veto_intelligence.registry_entry`. It is **not** using this draft PR. Other similarly named legacy/failed/staged worker services were discovered; no service configuration was changed.
- **Schema check: PASS.** Tables exist; `research_forward_runs=0`, `observations=0`, `virtual_fills=0`. No experiment has been pre-registered and **no server process is executing forward trades/simulations**.
- **Public data check: PASS.** RPC returns `NULL` by default, user model tables have RLS, anonymous direct reads of the research runs table are forbidden, authenticated direct reads of fills are forbidden. Public read RPC can only expose operator-approved `publish_public=true` summaries.
- **Source check:** BTC/ETH/SOL canonical marks were arriving in `veto.feature_snapshots` within a few seconds of the verified read; this only confirms data *at that query time*, not uptime or trade execution authenticity.
- **Runtime: NOT ENABLED.** The worker integration and viewer live in a GitHub **draft PR #466**; no worker flag or bootstrap has been enabled on production. This is not 24/7 running paper trading yet.
- **Validation:** Vercel typecheck and Academy JS suites passed for the draft preview. Python forward mathematical unit tests have been written but not independently executed against the deployed Python runtime. Supabase security advisor could not finish (project lint read timeout); manual RLS/grant checks passed, full advisor review remains required.

## Why this is not another historical backtest

The original Paper Lab 012 and Research Arena 013 look at past candles in the browser. This independent forward research experiment records a **newly observed canonical VETO market snapshot** into a Postgres ledger after an explicit operator pre-registration timestamp. It **never backfills** missed ticks or existing history into a "live track record". A paper intent decided using observations through time `t` is *only* modeled as filled when a **fresh future observation** `t+1` is received. A stale, repeated or future-dated source is rejected.

The five rule families are explicitly **educational templates, NOT Financial Frontier E0/E1 discoveries**: SMA 8/21, 20-observation breakout, mean reversion, buy and hold, cash/no orders. Each experiment creates exactly five virtual accounts sharing initial capital, costs, market symbol and wall-clock observations. All positions are long-only, no leverage, no actual market orders, no broker connectivity.

This is a bounded forward **paper research MVP**, not executable trading. The observed `mid_price` is not a real executable quote, bid/ask or fill. The market source is labelled `VETO_FEATURE_SNAPSHOTS_UNVERIFIED` because an internal feature row does not prove venue-independent timestamp authenticity. The model does not capture depth, impact, funding, queue priority, exchange outages, short exposure, liquidity constraints or venue fees. At every stage these limits must be visible.

## Included engineering

- DB migration (apply only after review): `db/migrations/20261010_research_forward_paper_v1.sql`.
- Append-only observations, simulated fills and per-model equity chart points; mutable current state for exactly five virtual model accounts; transaction-locked run, uniqueness of `run_key+market_ts`.
- Python pure math: `services/veto_intelligence/veto_intelligence/research_forward_core.py`; risk guard halts new decisions on a 25% virtual peak-equity drawdown (existing positions remain for observation; no phantom liquidation).
- Python worker: `research_forward_runner.py`; samples at most one newest `veto.feature_snapshots` observation per run at >=60s spacing, only if mark age <=90s; pending virtual intents expire after a >240s source gap. A missed window is NEVER backfilled or passed off as prospective performance.
- `main.py` integration: only when `VETO_RESEARCH_FORWARD_ENABLED=1`. It reuses the **existing** background DB pool; no new infrastructure subscription is required if the existing permanent VETO worker is already running. Keeping it disabled avoids unexpected database charges or worker traffic.
- Optional operator bootstrap CLI: idempotently creates one run and the five model rows. `publish_public=false` at startup.
- Operator-approved, sanitized read-only public RPC: `public.veto_research_forward_public_snapshot()` exposes one explicitly published experiment's 120 most recent virtual equity observations per model, source class, last market timestamps and risk statuses. Underlying DB tables have RLS and no anon/authenticated table grants. Neither brokerage credentials nor user funds are visible.
- `/forward-paper` viewer renders only genuine published observations and has **standby / unavailable / stale / risk-halted** states. Live-sounding labels are only used when the last market observation is fresh. It shows three responsive Recharts views (5-model return, drawdown, selected-model virtual exposure), cost and performance summaries, and RU/EN/HY copy. No demo results are substituted.
- Frontend negative tests: anti-spoofing and chart chronology; Python mathematical tests: no future signals, stale source rejection, pending order expiry, simulated cost accounting and virtual risk halt.

## Explicit operator release procedure (no implied auto deployment)

1. Review code, math tests, sensitive system impact and DB schema; back up intended VETO Postgres DB. Check source-table health and `veto.feature_snapshots` schema with a **read-only** query.
2. Run the migration on the correct project through the operator's approved migration pipeline. **Do not** point at an unknown Supabase project; do not run live orders. A migration must be executed before enabling the flag.
3. In a controlled environment with the proper `VETO_DB_URL`, explicitly bootstrap a run **after** deploying worker code. For example:

   ```bash
   export VETO_RESEARCH_FORWARD_ENABLED=1
   python -m veto_intelligence.research_forward_runner \
     --bootstrap --run-key VETO_BTC_FORWARD_V1 \
     --symbol BTC --capital-usd 1000 --fee-bps 10 --slippage-bps 5
   ```

   The row is private until the operator explicitly reviews and publishes. A second identical bootstrap does not rewrite its pre-registration timestamp or initial starting capital. Never publish old replay samples as prospective.
4. Enable `VETO_RESEARCH_FORWARD_ENABLED=1` **only** on the existing persistent VETO worker, then redeploy that worker. This must be separately checked on the deployed environment; shipping this PR to Vercel does NOT start the Python worker.
5. Observe DB writes and freshness, source lag, recovery from disconnects and all five model balances. Verify there are no duplicates and no unreviewed research claims. After independent review, if public release is approved, explicitly set `publish_public=true` on the intended `run_key` via the restricted operator DB console:

   ```sql
   update veto.research_forward_runs
      set publish_public=true, updated_at=now()
    where run_key='VETO_BTC_FORWARD_V1';
   ```

   This exposes only the documented sanitized RPC projection. If public exposure is undesired, leave it false. The site renders standby.

6. Check the `/forward-paper` page on mobile and desktop. Verify the source timestamp and explicit warnings. The front end polls every 60 seconds, but **polling is not market ingestion**.
7. Monitor runtime and DB load. To pause collection without editing the immutable history, set `VETO_RESEARCH_FORWARD_ENABLED=0` in worker env and restart, or change a run's `status` to `HALTED` in DB. No automatic bot grant or scientific promotion exists.

## Release and scientific gates

- Stop if Vercel TypeScript/Academy prebuild fails, worker Python tests fail, production DB source is stale, a schema change affects existing paper users, or any real order/account API is linked accidentally.
- Investigate data-provider contract IDs and timestamps. `veto.feature_snapshots` may combine venue/instrument context; do not call this a venue-executable Binance/Bybit trade record.
- Real forward scientific evidence needs preregistered hypothesis/version, independent holdout events, correction for testing multiple candidates, realized executable spread/fees, uptime incident log, reconnect and time-gap reporting, and replication on out-of-sample horizons. "Top virtual return" is not sufficient.
- Document version changes by opening a NEW run key rather than modifying frozen economics or editing logged results. Append-only triggers prevent accidental changes but do not establish third-party authenticity or defend against privileged DB admins.
- Do not enable autonomous production orders or connect the VETO trade bot. Proof-of-Edge remains a separate independent observed-capital and governance pipeline.

## Forward Paper Evidence Observatory 015 — source provenance (10 October 2026)

The live public Forward Paper UI now has an **inspectable evidence panel** in addition to strategy equity curves: 120 most recent truly recorded canonical source marks with source event time, receipt time and observed UTC market price; last 40 actual *modeled* forward fills with both pre-existing signal timestamp and modeled next-observation fill price, quantity, modeled fee and adverse slippage; data window gap lengths, clock disagreement, minute-window coverage and a downloadable versioned JSON proof packet.

The internal publication function in `db/migrations/20261010_research_forward_public_evidence_015.sql` is still **SECURITY DEFINER in an unexposed schema** and is reachable only through the public SECURITY INVOKER wrapper. It limits raw data to an operator-approved public `run_key`; no raw source account, identity, private cash/fund state or order credentials are returned. Existing five-model equity curves remain restricted to 120 observations and the packet identifies this as a *window*, not the full lifetime of the experiment.

**Forensics warnings:** VETO's feature snapshot mark is not an independently exchange-signed executable quote. In observed samples, source/worker time can differ by seconds, including negative age values (clock mismatch), and the nominal per-minute sample capture can skip minutes due to server/database pressure. Indicators such as sample coverage, source delta, gap length and portfolio drawdown are descriptive. They do not imply uptime guarantees, capital-market accuracy, statistical significance or independently verified alpha.

**Verification:** source table projection (22 observations, one modeled fill and five aligned virtual portfolios at initial rollout) was checked from Supabase. The validation rejects non-monotonic source clocks, unaligned model equity time series, impossible modeled fills, forged source prices and false claims of certified execution. Source-mark/fill arrays are never synthesized to fill missing periods. The JSON download contains only the same already-published sanitized forward research projection shown by the dashboard.

## VETO Research Intelligence 016 — non-inferential comparative analytics

**Deployment surface:** `/forward-paper` below the public source-mark observatory. Uses exclusively the existing operator-published `public.veto_research_forward_public_snapshot()` RPC; no new permissions, DB migrations, worker tasks, paid services or live trades.

The browser computes a **chronology-matched descriptive review** from the same last 120 recorded source observations and five aligned virtual equity curves. For each strategy it shows:

- Relative percentage-point difference against the costed virtual **Buy & Hold** account on exactly the SAME visible window, and against **Cash Control**. Those are not annualized excess returns or an alpha estimator.
- Model-specific window return, lifetime modeled fees, fraction of recorded sampling events holding virtual exposure, worst recorded peak drawdown in window and the last public virtual account value.
- Ledger reconciliation at the latest mark: public model cash + virtual asset units × newest public source mark ~= public model equity (tolerance $0.02 or 1ppm to allow storage rounding). A mismatch prevents any "clean" evidence label.
- Source condition gates: timestamps fresh within 180 seconds; sampling-window coverage and >4-minute gaps; negative clock-delta warnings, account completeness.
- Two control series: passive Buy & Hold (with hypothetical costs) and Cash (no order model). Three active rule families — SMA, breakout and mean reversion — are **educational baselines, not conclusions of E0–E2 Financial Frontier studies**.
- A plain-language connection to the Financial Frontier publication registry, with a strict "no auto-promotion" boundary between unconfirmed academic hypotheses and account/trading authority.

**Unconditional fail-closed scientific label:** `researchAuthority=NOT_VALIDATED`, `allowedToClaimEdge=false` for ALL input series, even a model with positive virtual returns or matching ledger. Review stages are `COLLECTING` (<100 forward observations or <24h from preregistration), `DATA_QUALITY_HOLD`, `RISK_HALTED`, and `DESCRIPTIVE_ONLY`. These statuses are **not** scientific acceptance, forecast confidence or trading permissions. Sample thresholds are practical *display quality checks*, not power calculations. Sharpe ratios, p-values, claims of independent market provenance or out-of-sample edge are intentionally omitted.

**Window bias:** when `observationCount>120`, the visible observations are a trailing subset, while account `feesUsd` is lifetime. The module uses per-model first **visible** equity to compute window-relative percentages; it never divides recent equity by original starting balance and mislabels a cumulative return as window performance. If data are stale or ledger accounting disagrees, the review switches to a quality hold instead of advertising a winner.

**Current unresolved scientific requirements:** price/receipt timestamps can have clock skew, missing sampling windows cannot be backfilled, the provider mark is not signed executable bid/ask, volume/market impact/funding and participant fill failure are absent, and adaptive selection from five candidates creates multiple-comparisons bias. No predictive claim is warranted until a separately preregistered hypothesis, a longer independently sourced holdout and real execution-cost audit have been completed.
