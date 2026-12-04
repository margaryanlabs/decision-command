# VETO Charts Exchange Command V197 · incident circuit breaker and actual QA deployment attempt
**Observed 2026-11-15 · Charts-only release train · DRAFT/NO-GO for real funds.**

## Implemented in PR #829

- Server-only incident journal and database-level order stop for Binance/Bybit/OKX Spot.
- A mismatch between provider order ID and VETO client order ID, a conflicting terminal result, decreasing cumulative fill or invalid quantity can create an owner-scoped audit incident and atomically set the affected exchange connection to `PAUSED`.
- BOTH `vc_live_reserve_spot_order` and `vc_live_claim_spot_dispatch` now explicitly reject `UNRESOLVED_EXCHANGE_INCIDENT` at the database layer, even if a route or a client erroneously tries to continue.
- Browser connection listing exposes **only** owner-scoped incident metadata (code, client ID, count/timestamps), never API key or ciphertext. The VETO dark/oxblood Exchange Command displays an accessibility-alert banner and locks active account execution.
- Key reconnect/revocation cannot silently erase evidence or reactivate a connection while an unresolved incident is present.
- Ambiguous venue ACK is `SUBMISSION_UNKNOWN_RECONCILE_FIRST`, not a rejection or a fill. No retries after unknown.
- Cache/REST responses can return older `OPEN` / `UNKNOWN` observations after terminal or partial fills. These return the higher-confidence persisted state rather than falsely overwriting it or tripping a circuit breaker.
- Numeric cumulative fill equality is exact-decimal; `0.10000000` and `0.1` are equal, while malformed `NaN`, exponent notation and nonzero deltas fail closed.
- New Node test source `tests/veto-charts-v197-execution-incident.test.mjs` added to `npm run test:charts-live-spot`.

## Supabase LABS2 migration verified

- Target **only** Charts LABS2 project `zomtqhwbkzvgbaxfzxvs`, never the original institutional VETO database.
- **Applied** `veto_charts_v197_execution_incident_circuit_breaker` from `docs/charts-release/sql-proposals/V197_EXCHANGE_INCIDENT_CIRCUIT_BREAKER.sql`, result `success:true`.
- Verified `vc_live_exchange_incidents`: RLS enabled; neither `anon` nor `authenticated` can read it; service_role can call incident RPC; other roles cannot.
- Verified `vc_live_reserve_spot_order` and `vc_live_claim_spot_dispatch` definitions BOTH contain the unresolved incident guard.
- Non-existent account incident report returned `ACCOUNT_MISSING`; no synthetic trading or user rows were inserted.
- At verification: **0 accounts, 0 orders, 0 incidents**.

## First actual Render QA deployment attempt and blocker

- Existing customer-facing `veto-charts-live` and all existing QA services remained untouched.
- Created an entirely new **free** Render Node QA service in Labssss workspace:
  - Service: `veto-charts-v196-exchange-qa-isolated`
  - ID: `srv-dbsr6qei0phs73dtuo10`
  - URL: https://veto-charts-v196-exchange-qa-isolated.onrender.com
  - Dashboard: https://dashboard.render.com/web/srv-dbsr6qei0phs73dtuo10
  - Branch: `feat/veto-charts-real-execution-sandbox-20261115`
  - Auto deploy **OFF**; no Supabase service credential, no vault encryption key, no exchange key; all trading and worker flags **FALSE**.
  - Planned build: `npm ci` → route tree → Charts and full TypeScript check → `npm run test:charts-live-spot` → Vite build; Node SSR start `npm run start:charts-server-v124`.
- Actual first deploy `dep-dbsr6r6i0phs73dtuq5g` was canceled **before npm executed** (about one second). Render log says: **workspace has run out of build pipeline minutes for the current billing period**.
- Render build-pipeline settings: https://dashboard.render.com/w/tea-dbo5kojm8hqs73fkdqv0/settings#build-pipeline
- Vercel preview remains blocked by build-rate-limit. GitHub Actions remains `startup_failure`.
- Thus no successful build, no browser or actual testnet integration evidence. Once build minutes are available, use the new QA service's manual deploy, not the production service.

## What was genuinely verified

- 28/28 independent executable pure state and numeric-quantity logic fixtures passed by direct evaluation of actual GitHub source (after stripping TypeScript type syntax). This is not `npm test`.
- 14/14 additional static contracts passed on V197 route/ledger/SQL/UI hard-lock and incident checks.
- The new `tests/veto-charts-v197-execution-incident.test.mjs` is committed but remains **unexecuted in the repository** because of the build-infrastructure blockade.
- Database read-back confirms owner/RLS/privilege and double-gate fail-stop, but no end-to-end incident stop was tested against an actual user connection.

## Operator incident-resolution acceptance

1. If Exchange returns a mismatched `orderId`, fill regression or conflicting terminal state, immediately stop this account (the V197 RPC does so atomically).
2. Keep account keys encrypted for forensics, do not automatically cancel, flatten or resend a doubtful order.
3. Operator must independently verify original client order, exchange order ID, fills/trades history, fee assets, spendable account balance and current position.
4. Record source evidence and compare all open/partial/unknown orders and balance deltas. Only after independent manual review may an authorized operator mark an incident resolved through a carefully reviewed service-only procedure.
5. Resolving a journal incident does **not** automatically unpause trading. Reactivation requires an additional separate approved workflow, reverified keys and a new strategy/risk receipt.
6. Until explicit operator tooling and audit logs exist, prefer leaving accounts PAUSED rather than creating a general user-facing "ignore incident" button.

## Release posture

**Real-money trading: NO-GO.** `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` remains source-hardlocked. No order or API secret was sent by this development. No merge, no production change, no DNS update, no payment plan upgrade.
