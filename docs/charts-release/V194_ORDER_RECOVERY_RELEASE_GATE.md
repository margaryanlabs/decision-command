# VETO Charts Exchange Command V194 — durable order recovery / signed-venue reconciliation
**2026-11-15 — DRAFT, NO LIVE EXECUTION OR RENDER DEPLOYMENT**

## Implementation in PR #829

- Introduced `src/domain/veto-charts-spot-order-state.ts` for fail-closed Binance/Bybit/OKX order status normalization.
- Correctly treats **IOC partially filled then canceled** as `PARTIALLY_FILLED_CANCELLED` (terminal with a nonzero executed quantity), not `PARTIALLY_FILLED` (still potentially working).
- Explicitly distinguishes `UNKNOWN` from zero fill. Missing or malformed `executedQuantity` is not a legitimate cancellation or fill.
- Bybit reconciliation now searches `/v5/order/history` when terminal orders disappear from `/v5/order/realtime`. Bybit documents that its realtime closed-order cache is not durable on restart and history may lag. Source: https://bybit-exchange.github.io/docs/v5/order/open-order and https://bybit-exchange.github.io/docs/v5/order/order-list.
- Replaced unlocked ledger state updates with owner-scoped `vc_live_apply_order_observation` RPC, which holds a row lock, rejects quantity regression / changed exchange order IDs, and preserves previously terminal outcomes.
- GET `/api/charts-live` now includes **owner-scoped safe order history** (no credentials). User can reconcile old `UNKNOWN` / `OPEN` / `PARTIALLY_FILLED` rows after a browser refresh.
- Revoking API keys pauses the account first. If any `RESERVED`, `ACKNOWLEDGED`, `UNKNOWN`, `OPEN`, or `PARTIALLY_FILLED` order remains, the key **is retained for exchange reconciliation**, no new orders are allowed, and UI explains why erasure is blocked. The key must still be revoked at the exchange by the owner.
- Reconnecting API credentials uses compare-and-swap against the previously observed account version; a key verification finishing after pause/revoke cannot silently reactivate the account.
- Final submit now uses only freshly verified decrypted credentials with matching credential fingerprint, not stale account metadata.
- All public browser actions reject LIVE-money key enrollment and LIVE order intents even if other server switches are changed.

## Independently verified LABS2 database migration

Target: consumer Charts Supabase **`zomtqhwbkzvgbaxfzxvs` ONLY**.
- Prior V193 exchange vault/ledger/rate limits are already installed.
- Applied migration **`veto_charts_v194_atomic_order_observation`**; Supabase reported `success:true`.
- Verified `vc_live_order_intents_state_check` includes `PARTIALLY_FILLED_CANCELLED`.
- Verified observation function `security_definer=false` (invoker); `anon_exec=false`, `authenticated_exec=false`, `service_exec=true`.
- A call for a nonexistent order returned `ORDER_NOT_FOUND`, no order inserted.
- After migration: **0 connected exchange accounts, 0 orders**; no trades placed.
- Supabase security advisors unchanged: three existing anonymous-callable privileged routines, ten existing authenticated-callable privileged routines, leaked-password-protection warning, 21 service-only/no-policy INFO notices. New function has no public grants.

## QA evidence and remaining work

- 14/14 isolated state-normalization runtime fixtures passed by direct evaluation of the committed pure helper; these include partial-cancel semantics, Bybit variant spelling, malformed cumulative fills, and unknown states.
- Node test suite `npm run test:charts-live-spot` includes the new status fixtures and contract tests but **has not completed** in the repository. GitHub Actions startup_failure and Vercel build-rate-limit block end-to-end CI proof; isolated fixtures do not substitute for typecheck, SSR build or E2E.
- Not yet completed: 3-venue actual testnet API credential verification, signed order POST, order history fallback E2E, two-owner isolation, dashboard mobile visual QA, private websocket fills and exchange portfolio reconciliation.
- Current API provides a **manual testnet IOC sandbox**, not an autonomous real-money Bot worker.
- Do not merge this PR or flip `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` until independent successful testnet, network egress, CI and server-origin strategy/risk approval.

## Required restart/timeout acceptance scenarios

1. API sends IOC but browser drops response -> persisted clientOrderId survives GET, exchange lookup returns same order; **no automatic resend**.
2. IOC fills 0 then EXPIRED/CANCELED -> terminal CANCELLED, free balance unchanged.
3. IOC fills portion then EXPIRED/CANCELED -> terminal PARTIALLY_FILLED_CANCELLED, executed quantity persists.
4. Bybit real-time cache loses closed order -> history fallback, no speculative CANCELLED.
5. Repeated stale ACK or history result after final FILLED -> RPC keeps final status.
6. Ledger reports filled qty lower than previous -> RPC returns FILL_REGRESSION.
7. User hits revoke with UNKNOWN -> account PAUSED, key retained, no new order, reconciliation available.
8. Key verification races with pause -> compare-and-swap fails; cannot reactivate silently.
9. User B requests user A client order ID -> owner filter returns ORDER_UNAVAILABLE.
10. Public request tries LIVE connect/submit -> 403, no provider call.
