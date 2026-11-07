# VETO Charts V57 — Autonomous Sentinel / Server Event Journal

**Review status: NOT ACTIVE 24/7.** Created 2026-11-07 on feature branch stacked on V56.
At inspection, Railway VETO services reported FAILED deploys and Supabase project
`iabqsmenoiksrnyoxabz` was `PAUSING`. No credentials were read or changed.
No migration, bot, server or recurring runner is activated by this PR alone.

## Architecture

1. Independent Node 24 background process `services/veto_sentinel/worker.mjs`.
   Observes genuine Hyperliquid `trades` and `l2Book` streams for **BTC,
   ETH, SOL perpetuals only**. One process, one socket and six subscriptions.
   Reconnects with bounded exponential backoff; resets order-book continuity.
2. Strict source engine `engine.mjs`: real exchange times only, no snapshot
   replays, no cross-symbol events, no invalid prices, no future bars/trades.
   Significant observed prints >=100k USD, max 1 record per market/side/minute.
   Resting depth >=250k USD with >70% imbalance on THREE distinct recent
   L2 snapshots, max 1 record per market/side/90sec. L2 orders can disappear.
3. Durable, idempotent append-only market journal keyed by SHA-256 event ID
   in Supabase PostgREST; service role key **server-only**.
4. Persistent per-market L2 heartbeat. UI labels live background observation
   ONLY after a fresh exchange timestamp AND fresh server checkpoint. Receipt
   must independently pass exact symbol + schema validation.
5. Read-only compact **Server Sentinel** inside V56 Context.
   A client still sees historical records after page reopen if database works,
   without needing to keep their chart tab open. If sources are unavailable,
   it explicitly says **NOT VERIFIED** and displays no invented events.
6. Optional Telegram operator messages (not user-specific subscription):
   explicit environment opt-in with bot token and chat ID. Only important
   prints >=2M quote USD or persistent resting depth >=10M; at most one send
   per symbol per 5 minutes per process; messages clearly say no trading signal.
   Durable PENDING/SENT/EXPIRED/FAILED outbox, retry up to three times.
   Sending is at-least-once (a crash after Telegram accepts but before DB ACK
   may duplicate a message); no delivery guarantee.

### Strictly not claimed
- Real 24/7 uptime, payment or trade execution, current Decision Engine
  admission, statistically validated alpha, CVD, cross-venue order flow.
- Local-only Scenario Watch submissions or personal push subscriptions. Existing
  browser Watch remains local-only; nothing silently uploads local user data.
- Sent messages when bot keys are absent.
- Full capture of exchange history over disconnects; no false backfills.

## How to activate, after infra restored and reviewed

1. Restore VETO Supabase and Railway separately. Check billing and existing
   project/workers; do **not** replace current production services.
2. Apply the new reviewed migration:
   `supabase/migrations/20261107093000_veto_sentinel_public_market_journal.sql`.
   Check RLS: anon/authenticated can SELECT time-limited PUBLIC MARKET FACTS
   only; service-role can write. No wallet/customer fields.
3. Create a **separate single-replica** Railway background service on approved
   V57 commit. Node.js >= 24. Start command:
   `node services/veto_sentinel/worker.mjs`.
4. Server-only env (never `VITE_`):
   - `VETO_SENTINEL_ENABLED=true`
   - `VETO_SENTINEL_SUPABASE_URL=https://<VETO-project>.supabase.co`
   - `VETO_SENTINEL_SUPABASE_SERVICE_ROLE_KEY=<secret>`
   - optional `VETO_SENTINEL_TELEGRAM_TOKEN=<bot-token>`
   - optional `VETO_SENTINEL_TELEGRAM_CHAT_ID=<verified-operator-chat>`
   - optional `PORT=<railway-assigned-port>` for `GET /healthz`
5. Configure separate service with *one replica*. Service health reports
   503 unless ALL three instruments have fresh real L2 and DB checkpoints.
   Confirm live rows from external PostgREST; verify no PENDING backlog,
   and test disconnect->DEGRADED->recovery.
6. Client preview requires public publishable Supabase URL/key; the
   separate server-side secret **must never be embedded**. The current
   static Render review can show V57 history/heartbeat only when this
   real public read model exists and is healthy.
7. Before production ensure DB security/performance advisors and site QA;
   measure uptime and mobile Android.

## Run tests

```bash
node --experimental-strip-types --test tests/veto-sentinel-v57.test.mjs
npm run test:charts-sentinel-v57
npm run build:charts-render
```

All tests use deterministic injected source timestamps and mock persistence.
Real 24/7 delivery requires deployment and external uptime observation.
