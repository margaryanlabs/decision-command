# VETO Charts V125 — Command Center & Decision Surface

Date: 2026-11-11. Status: **ISOLATED DRAFT / NOT PRODUCTION CERTIFIED**
Base: `release/veto-charts-v109-paper-rc-20261109` (`33d25f52`)
Review: PR #762. Scope: consumer VETO Charts only, not institutional VETO Intelligence or exchange execution.

## Product contract

First authenticated screen is a personal **Command Center**, not a user-profile/settings page.
One glance must answer: which verified markets are being watched, what virtual bots the owner has, which bots have fresh server heartbeats, what has changed in their registered observations, and where to resume analysis. Never show invented wins, P&L or healthy states.

Desktop navigation: Overview, Charts, Paper Bots, Watchlist, Journal, Strategy Lab, Exchange (read-only), Cloud, Account.
Mobile bottom: Overview / Charts / Bots / Journal / More; Strategy Lab and settings in More.
Bot management is a first-class account tab. The **same** `VetoAutoPaperLive` view is embedded in account and displayed as an overlay from terminal; existing RPCs only:
- `veto_chart_paper_dashboard`, owner-only read;
- `veto_chart_paper_control`, owner-only START/PAUSE/RESUME;
- `veto_chart_paper_observer`, public observer;
- `veto_chart_paper_public_runs`, public-only runs.
No second server, bot runner or trading execution API.

Current personal Paper strategies: VETO_GUARDED, MOMENTUM, MEAN_REVERSION, BREAKOUT. Any research-only strategy must remain visibly research-only. Real trading remains locked.

## Decision Surface contract

Mount under Smart and Advanced (historical visual preset formerly called Pro); Clean must remain clean. Render last verified closed-candle regime, two conditional boundaries and verified invalidation evidence. Click boundary to select existing scenario and reveal VETO Lens proof. No entry or stop order is implied.

Condition validity: exact `chartSliceKey`, `READY` OHLCV, 2 future consecutive close rule, non-replay, current visible viewport and no corrected/stale source. On uncertainty, display WITHHELD. Effort-range anomaly is **only** observed OHLCV, not CVD, bid/ask aggression, liquidation volume or proof of a profitable edge.

## Approved implementation status (this PR)

- Command Center live-paper owner pulse, real heartbeat freshness / unavailable / empty states.
- Account-side embedded Paper Bot, old terminal overlay preserved.
- Desktop/mobile navigation updates and Paper -> verified market chart link.
- Conditional Decision Surface, closed-bar OHLCV effort/range warning, current-only guards.
- Opt-in Risk Lens with scenario-boundary hypothetical loss, optional account equity and assumed costs, no exchange call.
- V125 source-contract test.

## Not implemented; future slices

P0:
1. **Implemented first slice:** optional interactive Risk Lens reusing `veto-trade-risk-preview.ts`; all account/notional/cost inputs are explicitly user supplied, no live order. Follow-up: use `paper-risk-planner.ts` for advanced owner paper risk budget and add full validation/broker-specific costs.
2. Reliable Watch Scenario center and multi-condition alerts with opt-in settings and audit logs; no invented always-on worker.
3. Contextual bot markers on the exact same verified candle instrument, cross-navigation to an immutable Paper decision receipt.
4. Responsive design QA: 360/390/540/Fold/768/1440, one-handed touch, overlay focus, keyboard & reduced motion.

P1:
5. VETO Contradiction Radar with signed source timestamps and qualified directional trade flow / L2 / OI; no directional inference from OHLCV effort alone.
6. Liquidity Memory (continuous L2 snapshots, bounded retention, provenance and venue-specific limitations).
7. Historical analogues with point-in-time folds, matched controls, sufficient sample, costs and honest missing-data status.
8. Decision Timeline with append-only receipts and updated evaluation state.
9. Paid entitlements for monitoring scale and audit depth, **never** hiding risk warnings.

## Safety/architecture invariants

- Consumer Charts Supabase project is distinct from institutional Intelligence Supabase. Browser does not read institutional-private data or own service keys.
- Institutional Python Intelligence read model remains read-only, separately approved, no client authorization or order execution.
- Personal Paper dashboard owner isolation, `auth.uid()`, RLS and hostile two-account tests required before promotion.
- No historical strategy P&L or public forward Paper performance can be marketed as externally verified alpha. Neither justifies real trading.
- No default live trading, customer billing, notification spam, production migration or domain cutover.

## Release gates (not all passed)

```sh
npm ci
npm run typecheck:charts
node --test tests/veto-charts-v125-contract.test.mjs
npm run build:charts-render
npm run qa:charts:production
```

Plus real-browser account/OTP and Paper authentication tests (owner A / owner B), source freshness, hosted Chromium, physical Android, fail-closed Supabase RPC privacy checks. V109 RC / V124 SSR / Strategy Registry are separate concurrent branches and must be reconciled, not overwritten.

**V125 draft is not a production deploy or proof of finished end-to-end functionality.**
