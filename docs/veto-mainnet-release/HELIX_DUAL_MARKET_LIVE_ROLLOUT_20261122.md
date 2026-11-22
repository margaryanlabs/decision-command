# HELIX LIVE: Spot + Binance USDⓈ-M Futures — production rollout gate
Date: 2026-11-22. Owner scope: **both Spot and Futures**. Proposed Blueprint: `render-helix-live-spot-futures.yaml`.

## Verified infrastructure
- Charts SSR service `srv-dbqctpl6e07s73eri20g`, deployed code `a50a82a6` on Render LABS; explicit real-trading and Spot host flags are enabled.
- Existing HELIX `srv-dbvngvff3r2c73cqedp0` is a separate **acceptance-only** service with `dispatch_enabled=False`. Never mutate it to a production executor.
- The Charts Supabase project `zomtqhwbkzvgbaxfzxvs` already contains private schema `vc_live_internal`, including `live_bot_runs`, `bot_market_releases`, `perpetual_jobs`, `binance_futures_protection`, `spot_automation_mandates`, and service-only public RPC wrappers. All live accounts, mandates, releases, jobs, executions, futures positions and protection rows were zero at the time of audit.
- Code supports authenticated Binance Spot trade enrollment, Binance USD-M futures trade-key enrollment, per-market owner risk mandates, `bot-start/pause/stop/emergency`, futures decisions, claimed job dispatch, Binance-native reduce-only STOP_MARKET/TAKE_PROFIT_MARKET algo orders, and reconciliation. Source tests are not proof of signed Mainnet execution.

## Non-negotiable end-to-end objective
A LIVE label is NOT a live trade. Prove, for each market separately:
1. Signed authenticated Binance UID and permission verification on the intended execution host; dedicated key without withdrawal permission; IP restriction bound to actual egress IP.
2. Owner- and account-bound risk mandate and dated market/strategy release; exact fresh data, trading scope, leverage, exposure, loss limits, strategy version, and explicit consent.
3. A real **owner-authorized minimum-size pilot** with persisted client order ID, venue acknowledgement, observed fill/partial fill or a correctly reconciled rejection.
4. For Futures, independent live proof that native protective stop and take-profit are both acknowledged at Binance (or a blocked unprotected-entry state) and remain recoverable across worker restarts. Validate mark-price trigger, one-way vs hedge mode, margin, funding, position size, reduce-only and unknown order responses.
5. Emergency/stop prevents new entry, while existing executed positions retain protective recovery. Alert and fail closed on stale credentials, unresolved position, skipped stop, delayed heartbeat, lost lease, unknown response, insufficient equity, or unavailable venue.
6. Explicit separation of `LIVE_RUNNING`, `CONNECTED_READ_ONLY`, `WAIT`, `HALTED`, and `EXECUTOR_OFFLINE`. A user pressing Start only records consent if no executor is healthy. Do not advertise it as a successful execution.

## Deployment plan
1. **Review additional recurring Render cost and explicitly approve Blueprint** before creating the separate worker and database. Blueprint creation is a plan, not active trading. New Frankfurt resources, no adoption of existing acceptance services.
2. Create dedicated producer database; apply `services/helix_execution/migrations/001_spot_worker.sql` then `002_spot_reconciliation_queue.sql` under an admin connection, verify schema and role grants; provision unique `veto_helix_worker_login` with least-privileged access. Supply its DSN to new worker as a secret. **Never place the admin DSN in the worker.**
3. Create two *different* 48+ character URL-safe bearer secrets. Spot token is shared only between Charts SSR and production worker. Futures token is shared only between Charts SSR and production worker. No token is sent through chat or committed.
4. Stage read-only TLS connectivity from production worker to `https://vetointelligence.com/api/charts-perpetual-worker` using a distinct shadow token and signed bearer, and to Spot ingress. Validate worker start/stop/restart, data isolation and live venue egress.
5. Implement and fixture-test owner-approved mandate sync from Charts `vc_live_internal.spot_automation_mandates` into `helix_execution.spot_mandates`. This bridge **does not yet exist** and must not copy unrelated customer data. Use authenticated server authority and reconcile revocations/expiry. No autonomous Spot dispatch is possible without it.
6. Run Futures worker-only `VETO_CHARTS_PERPETUAL_WORKER_ORIGIN=https://vetointelligence.com` + separate `VETO_CHARTS_PERPETUAL_WORKER_TOKEN`. Configure `VETO_CHARTS_PERPETUAL_WORKER_ENABLED=true` and `VETO_CHARTS_FUTURES_AUTOMATION_ENABLED=true` on Charts SSR only after verified worker health; no owner orders before separate pilot.
7. Set `VETO_HELIX_RECOVERY_ENABLED=true` before `VETO_HELIX_LIVE_DISPATCH_ALLOWED=true`. Confirm signed webhook and claim/reconciliation. Strategy releases must be recorded server-side per owner/market/strategy/version, never forged by a browser.
8. **Current schema admits exactly ONE Binance Mainnet account per Charts owner** (UNIQUE owner_id,venue,mode). For both Spot and Futures, onboard ONE dedicated Binance API key with independently verified permissions for BOTH markets through Spot enrollment, then issue a separate signed Futures permission receipt in HELIX bot controls. Do not connect a second Futures key: the existing DB rejects duplicate Binance Mainnet accounts. Market-scoped credentials would need a separate schema/UI migration. No withdrawals.
9. Check HELIX owner access separately. `checkHelixPrivateAccess(ownerId)` must return GRANTED before HELIX starts. For the owner pilot use an exact owner-bound administrative entitlement, not a forged customer payment or blanket public bypass. HELIX $149 customer checkout is separate.
10. Complete an explicitly owner-authorized, minimum-size micro-order pilot, verifying signed order/fill/stop/TP receipts and position reconciliation through Binance + the separate Charts ledger.
11. Only then promote to normal pilot/production. Maintain a quick kill switch that stops entries, and separate restoration for existing positions.

## Existing / still missing
- Render production worker infrastructure: **not created** (Blueprint proposal only).
- Real connected owner account and API keys: **none**.
- Producer-mandate bridge: **missing**.
- Real signed Mainnet pilot: **not run**.
- Real native Futures stop/TP verification: **not run**.
- Futures dispatch/reconciliation infrastructure code: **exists in Charts** but not yet exercised by a dedicated production worker.
- There is no possible promise of order fill, continuous exchange uptime or profitability.

Never use research Supabase, research Render databases, keys or roles for Charts execution.
