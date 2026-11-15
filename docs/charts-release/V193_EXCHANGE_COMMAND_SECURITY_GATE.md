# VETO Charts V193 — Exchange Command / security release gate
**2026-11-15 · DRAFT / Charts consumer only · NO LIVE MONEY**

## Scope actually committed

- Premium isolated /account Exchange Command workspace, 10 venue catalog cards, 9 local SVG brand vectors (MEXC neutral fallback). Only **Binance, Bybit, OKX** have server testnet spot adapters; all other tiles say *Planned* and cannot accept API keys.
- No second public API service: same-origin Charts Nitro SSR /api/charts-live, verified LABS2 owner JWT.
- Testnet credential verification, per-owner AES-256-GCM envelope, metadata-only listing, pause, credential erasure/revoke, authenticated quote, risk preview, one-shot IOC, manual reconciliation.
- Browser never sees another owner's secrets or ciphertext by design; protected server roles must be verified operationally.
- Hard source interlock `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false`. Both server LIVE flags do not authorize real-money orders.
- Durable safety SQL *proposal*: owner/venue unique vault, per-order unique client id, $25 max/order, $100 max/day, 20-second cadence, owner-scoped request limits, RLS with no anonymous grants, audit ledger.
- Built to coexist with current Paper Bot without allowing virtual outcomes to become real trades.

## Actual project safety inspection (Charts-only LABS2)

Read-only query against project `zomtqhwbkzvgbaxfzxvs` on 2026-11-15:
- Project state: **ACTIVE_HEALTHY**, PostgreSQL 17.
- Public tables with prefix `vc_live_%`: **0**. Therefore none of this code can successfully store a trading key or submit a trade to the exchange: backend fails closed until schema is reviewed and installed.
- Existing Supabase security advisors (unrelated to this new schema; not altered):
  - 3 publicly callable SECURITY DEFINER functions in Paper observer/decision-chain area, flagged WARN. Review parameter validation and intentional public data scope before launch.
  - 10 authenticated-callable SECURITY DEFINER functions flagged WARN. Check owner authorization and explicit grants; do not blanket revoke (may break Paper/Community).
  - 18 RLS enabled without policies (INFO, may be intentionally service-only).
  - 1 leaked-password protection configuration warning. Investigate auth method and protection setting.
  - Security docs: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable

## P0 blockers before testnet enablement

1. Review SQL proposal with DB advisors, grants, schema exposure and owner A/B isolation; apply it **only** to LABS2 Charts with rollback plan. Preserve institutional database.
2. Configure 32-byte exchange vault master key and Charts-only service role on isolated Nitro SSR. Never use a VITE_ env variable for secrets or institutional service roles.
3. Run `npm run test:charts-live-spot`, typecheck, full project prebuild and mobile browser QA. GitHub Actions was observed in startup_failure; Vercel build-rate-limit blocked CI, so tests are **unverified**.
4. Verified 2-user A/B test: user A credentials / orders must not appear in B responses; metadata-only list, no secrets, request throttles.
5. Real TESTNET key signup and one controlled test IOC + status lookups on Binance, Bybit and OKX. Test cancel/partial fills, timeouts, unknown order id, invalid keys, revoked keys, duplicate client IDs, and account pause.
6. Signed request nuances, symbol precision filters, fee/spread and provider-specific rate limits require independent testing. This iteration does not claim exchange acceptance.
7. Test paused/revoked account behavior under race with a pending order and service restart. Ordinary pause/revoke does NOT cancel orders already sent to exchange. For a compromised key, user should revoke on exchange as well.
8. Limit credential logging, use HTTPS, server-side monitoring and Sentry/etc redaction (not yet installed). Ensure NTP and egress/IP allowlists, region-specific API endpoints and exchange terms compliance.

## P0 blockers before autonomous real-money execution

Even after testnet passes, the current code is NOT a production trading bot:
- Paper research decisions are not executable instructions. Need independent strategy/risk authorization from server.
- Mandatory portfolio / position / outstanding-order reconciliation, fresh exchange filter metadata,
  fee precision, slippage, maximum daily loss, stop/protective orders, emergency cancellation,
  WebSocket private fills, stale-stream / downtime handling, operator alarms.
- Manual portfolio and account approval, exchange permissions audit, rigorous reconciliation, safe balance reservation and periodic key rotation.
- For future derivatives: leverage and margin isolation, liquidation planning, cross-venue exposure and funding risks.
- Independent audited source release required before changing live hard OFF.

## Honest public labeling

The exchange directory can be published as an interface preview with **Testnet adapters (3)**,
**Planned integrations (7)** and **Live execution OFF**. Do not advertise all venues as connected,
do not advertise real-money auto-bot availability, and do not promise returns.
