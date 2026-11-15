# VETO Charts V195 — dispatch/pause race and passive TESTNET reconciliation
**2026-11-15 · isolated LABS2 Charts · DRAFT; real-money trading hard OFF**

## Installed database change

Applied migration `veto_charts_v195_atomic_spot_dispatch_claim` to consumer Charts project `zomtqhwbkzvgbaxfzxvs` only. Supabase returned success. No institutional VETO database, production domain or bot strategy code was changed.

**Independent SQL read-back:**
- `vc_live_order_intents.state` allows `DISPATCHING`.
- `vc_live_claim_spot_dispatch(uuid,uuid,text,text)` is `SECURITY INVOKER` and callable only by service_role (not `anon` or `authenticated`).
- A fake/nonexistent account returns `ACCOUNT_MISSING`, and no order is placed.
- The RPC locks the exchange account row, verifies the owner and current credential fingerprint, then atomically updates exactly one `RESERVED` client order to `DISPATCHING`.
- A concurrent pause/revoke must acquire the same account row lock: if pause commits first, dispatch claim is denied. If dispatch claim commits first, the request is **in flight and may still execute even if paused immediately thereafter**. Never advertise pause as retroactive cancellation.

## Updated execution sequence

1. Verify Charts bearer (browser TESTNET only), immutable requested symbol/side/quantity/client ID.
2. Fetch market quote and fresh exchange precision rules; enforce $5-$25 notional and price deviation.
3. Reserve order atomically in owner-scoped ledger, observing $100/day, 20s cooldown, duplicate rejection.
4. Fetch fresh quote/venue rules and signed spendable spot balances; verify unchanged credentials.
5. Claim `DISPATCHING` via new atomic RPC, locked against pause.
6. Reject if quote/rules/balance became stale during the claim. Record rejection without touching exchange.
7. Submit a **single** signed IOC. No automatic POST retries even if provider returns timeout/5xx.
8. Persist ACK, terminal/partial status or UNKNOWN; continuously available manual journal reconciliation plus optional bounded recovery hook.

## Passive recovery — implemented, not scheduled

Files: `src/lib/veto-charts-exchange-recovery.server.ts` and `src/routes/api.charts-exchange-recovery.ts`.

- POST `/api/charts-exchange-recovery` is a *same-origin SSR application route*, not an additional service.
- It returns 404 unless the **server-only** `VETO_CHARTS_EXCHANGE_RECOVERY_ENABLED=true` and a strong 48+ character `VETO_CHARTS_EXCHANGE_RECOVERY_TOKEN` match in `Authorization: Bearer …` using timing-safe hashing.
- In production it additionally requires HTTPS, and rejects requests with a browser Origin.
- It selects at most **3** TESTNET orders older than 15 seconds in unresolved states and calls the existing **read-only** per-owner exchange lookup; never creates, modifies or retries orders.
- Successful response returns only aggregate counts, no API keys or user IDs.
- The hook **does not automatically schedule itself**. A server cron should invoke it at a reviewed interval after stage tests. Do not configure frequent public calls or expose the token to the browser.
- Recovery is available even after new-order TESTNET execution is paused/disabled, as long as the Charts-only vault and service key remain available.

## Server-only configuration checklist (Render isolated SSR service)

```sh
VETO_CHARTS_PRODUCT_SITE=true
VETO_CHARTS_SUPABASE_URL=https://zomtqhwbkzvgbaxfzxvs.supabase.co
VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY=<existing LABS2 publishable key>
VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY=<LABS2 server-only service role>
VETO_CHARTS_EXCHANGE_VAULT_KEY_B64=<new 32-byte cryptographically random base64 secret>
VETO_CHARTS_EXCHANGE_TESTNET_ENABLED=false
VETO_CHARTS_EXCHANGE_RECOVERY_ENABLED=false
VETO_CHARTS_EXCHANGE_RECOVERY_TOKEN=<new independent random secret, at least 48 characters>
VETO_CHARTS_REAL_TRADING_ENABLED=false
VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED=false
```

Never put any credential, service role key, encryption key, signing token or exchange private key into a VITE_ variable, GitHub, frontend payload, conversation or logging service. **Do not generate/reset the vault key on every deploy**: it is required to decrypt all existing accounts; store a recoverable backup in a secure secret manager. Key loss makes encrypted credentials unrecoverable.

The Charts billing service supports an alternate `VETO_CHARTS_SUPABASE_SECRET_KEY` environment variable. The Exchange adapter now **fails closed if that effective service key differs from the Charts owner's service-role key**. Prefer one consistent isolated Charts service key and do not mix institutional credentials.

## Explicit NO-GO: real-money launch remains uncertified

- Must run actual `npm run test:charts-live-spot` and typecheck, Nitro SSR build, security and mobile QA. GitHub Actions startup_failure and Vercel plan build-rate-limit still block full CI.
- Must run signed account verification and controlled IOC/partial fill/cancel/timeout E2E using separate official TESTNET APIs for all 3 venues, with documented API key permissions and IP restrictions.
- Need operational dedicated egress IP, private trade/fill streams, position reconciliation, capital risk ledger, max drawdown circuit breaker and certified bot risk approvals.
- Production Render service and scheduler are **not configured in this PR**.
- Real-money source flag remains `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false`.
- No real/testnet order has been submitted by the development activities documented here.

The security reviewers must treat all automated test-source assertions as supplementary. Full runnable integration and two-user A/B isolation checks are mandatory before deploying the execution feature.
