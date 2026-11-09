# VETO Chart — Forward Paper Engine (VP Series)

**Status:** private development PR #753 / independently published Render review preview.
**Main V73:** unchanged. **Historical Best Case:** removed from the chart, draft PR #752 closed.

## Execution model

This is a server-executed, forward-only, **virtual** spot-long/flat strategy
runner. It never signs or sends orders to an exchange. All virtual fills are
created at the time of a fresh observed public quote, with modeled costs.

Architecture:

1. `Supabase Cron` invokes `veto-chart-paper-worker` approximately every minute.
   Authentication uses a Vault-backed secret read by a restricted
   `service_role` RPC, never a token embedded in the client.
2. Worker fetches Hyperliquid **perpetual-market reference** mid price, **closed**
   1-minute bars and the live L2 order book for each tracked instrument.
3. `strategy.ts` applies data-quality guards, regime context, the selected VP
   hypothesis and market-safety checks. Missing, stale, crossed, gapped,
   dislocated, or illiquid evidence produces WAIT rather than assumed BUY.
4. An owner-scoped SQL worker RPC serializes the state change, deduplicates
   each minute, applies modeled fees/slippage and executes one of BUY, CLOSE,
   WAIT or HALT. SQL records actual `observed_at` and `recorded_at`.
5. The native Chart UI loads authenticated personal runs and public observer
   runs from **read-only** RPCs. It polls while visible. Closing the browser
   does not stop Cron or delete the ledger.

### VETO Python Engine boundary

The existing Python VETO Intelligence `engine.py`,
`tactical.py`, `pretrade_engine.py`, admission and market safety routines
form a much richer research pipeline. In particular, `tactical.py` explicitly
says its quality signals do **not** emit BUY/SELL. The VP-Series module is
a **distinct research-to-Paper adapter based on VETO's safety-first principles**,
not a deployed copy of the complete Python champion or an authorized real
execution strategy.

A full integration would require a healthy and reachable Python research
service, evidence-versioned inputs, a point-in-time decision API and
monitoring. It must not silently fall back while claiming the Python model
has approved a trade.

## VP hypotheses

- **VP-01 / VETO Guarded Fusion:** 5/20-bar trend, prior-range breakout,
  volatility and freshness gates, plus measured L2 depth imbalance,
  microprice, spread, top-book sanity and market-price consistency. Missing
  L2 evidence disables entries.
- **VP-02 / Momentum:** closed-bar 5/20 SMA trend; still gated by continuity,
  freshness, quote plausibility and volatility.
- **VP-03 / Mean Reversion:** observed deviation from the short-term 20-bar
  mean, with the same evidence filters.
- **VP-04 / Range Breakout:** observed public mid against prior 12 bars,
  evidence-gated.
- **VP-00 / Baseline:** read-only public observer showing a simple forward
  benchmark. Does not claim alpha or VETO strategy authority.

Research labels are not backtest ranks or guaranteed profitability.
`confidence` is an internal evidence score, **not probability of profit**.

## Execution and risk policy

| Parameter | Conservative | Balanced | Aggressive |
|---|---:|---:|---:|
| Maximum paper exposure per entry | 12% of cash | 25% | 42% |
| Strategy stop condition | 0.6% | 1.2% | 2.2% |
| Take-profit condition | 1.1% | 2.2% | 3.8% |

- Approximate fee: **7 bps per side**; adverse execution slippage: **2 bps
  per side**. These are assumptions, not actual fill receipts.
- At most **one open long**, no leverage, no short position and no real-money
  API. The public price is a reference, not executable spot quote proof.
- Three-minute reentry cooldown; 240-minute position-time exit.
- 10% paper equity drawdown from the high-water mark triggers a forced modeled
  exit and `RISK_HALTED` status.
- Pausing suppresses new entries, but open positions continue to be
  observed and can be closed by protective exit conditions.
- Risk-halted accounts require review; no optimistic hidden resets.

## Persistence, authentication, safety

- `public.veto_chart_paper_agents`: individual runs and balances.
- `public.veto_chart_paper_ticks`: minute price and decision receipts.
- `public.veto_chart_paper_fills`: immutable forward model fill receipts.
- All tables have RLS on, no direct `anon`/`authenticated` table grants.
- Owner-only control and dashboard RPCs verify `auth.uid()`. Worker writes
  and scheduler verification are `service_role` only.
- Public observers can be read via a specifically limited SECURITY DEFINER
  function, not used to control another account. Authorization was checked.
- Maximum three running and 30 total owner runs to bound abuse.
- Email magic-link redirect must be allowlisted in Supabase Auth before
  claiming personal sign-in has been validated on production devices.

Security advisor flags expected PUBLIC/OWNER SECURITY DEFINER RPC access;
these are narrowly scoped by explicit entitlement checks, but should be
audited again during production hardening. RLS-without-policy notices on
private tables are intentional because all access uses restricted RPCs.

## Verified / not verified

Verified as of 8 November 2026:
- Render preview TypeScript and automated contracts pass.
- Supabase Edge worker v4 deployed and served HTTP 200.
- Cron active and persisted separate VP-01, baseline and Momentum
  observations and genuine virtual fills. Unauthorized guest control denied.
- Explicit proof of no duplicate fills for an already-processed minute.

Not yet verified:
- A complete authenticated email-link round trip on the user's Android;
- Interactive touch/visual browser QA on the actual device;
- Statistical strategy advantage after costs; no positive expectation is
  claimed;
- Direct runtime integration with the full VETO Python research engine;
- Real exchange market orders (intentionally locked).

Preview: https://veto-charts-v74-auto-trade-preview.onrender.com

This preview URL is **publicly reachable** if shared. It is not an access
control mechanism. Keep personal information out of public test sessions.
