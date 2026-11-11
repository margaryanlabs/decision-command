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

## V126 continuation / Render deployment target

The user-confirmed primary host for consumer Charts is **Render**. Do not assume Vercel is the release environment.

Render Labssss workspace: `tea-dbo5kojm8hqs73fkdqv0`.
Existing V109 RC: `srv-dbp27pbbc2fs73dsf9d0` (leave unchanged).
Existing V124 SSR QA: `srv-dbq0vd15efls739b9c4g` (separate branch).
Isolated V125 review: `srv-dbq4k66k1f9s73djpvq0`, static URL `https://veto-charts-v125-command-qa.onrender.com`, auto-deploy off.
The V125 service uses a synthetic `.invalid` auth URL and nonfunctional `sb_publishable_qa_*` key **only** to let mock/intercepted Chromium UI tests run. No real customer auth is connected; an explicit account QA banner is rendered when `VITE_VETO_CHARTS_SYNTHETIC_QA=true`. Never turn that flag on in production.

V126 code now:
- Source-bound one-tap Scenario Watch prefill from the Decision Surface. The user must still confirm the local-only watch in existing scenario panel; no background notifications claimed.
- Real, time-limited V55 trade-vs-L2 comparison exposed as Contradiction Radar on the VETO LIVE strip. Markers expire after silence, not merely on WebSocket events.
- Clear stale indicator in top-level LIVE view. No invented confidence, market forecast, directional signal, Paper order or liquidity manipulation proof.
- Paper account deep links, owner/public filtering and QA exercise of mobile Paper controls.

Release gate remains required and must not be disabled. A successful Render static QA build with synthetic auth proves **UI only**; it does not prove real Supabase sign-in, private RLS or a deployable SSR API.

## V127 — Device-only Watch Center in personal workspace

Account adds a **Watch Center** tab (desktop and mobile More) and Overview shortcut.
Its read-only view uses the identical validated `veto-charts-scenario-watches-v1`
archive consumed by the terminal, with a single exported storage-key constant
and ten-item limit. It shows saved WAITING / CONFIRMED / DATA_GAP states,
observation timestamps, level and market links, and specifically discloses:
**it is browser-local, shared across users on the same device, not synchronized,
and only the open terminal polls new market data**.

The account NEVER creates, modifies, re-evaluates or persists Watch entries.
A corrupt archive remains intact and is surfaced as an error with an instruction
to export via the terminal. This deliberately avoids claiming 24/7 server alerts.
Cloud per-user watches require a later owner-scoped database and worker design.

## V129 — Paper Dock / chart-side owner read model

The verified current chart now mounts a compact read-only Paper Dock **only for
authenticated owners and non-Replay/current viewports**. The dock uses the
existing VETO Charts Supabase `veto_chart_paper_dashboard` RPC, filters by exact
chart symbol and validates all returned owner fields. Public runs never appear
as private. A user switch clears old owner's data immediately and triggers a
second authenticated owner check after the RPC before displaying the result.
Offline/rejected ledger results show UNKNOWN, not fabricated health or equity.

Each run shows virtual equity, change relative to its own virtual start, last
server decision and independently expiring 160-second heartbeat. A button
opens the *existing* Paper overlay, selecting only a returned owner run;
a deep-link navigates to the full account `/account/?view=bots&run=<id>`.
A forged run query cannot bypass server-selected ownership. No second bot
engine, new data provider, real trade or monetary action is added.
