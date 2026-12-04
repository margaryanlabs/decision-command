# VETO Charts Exchange Interface Contract — handoff to bot team
**2026-11-15 · stable boundary proposal; no live-money bot endpoint exists yet**

## Ownership
- **Exchange integration (this PR):** secure user exchange accounts, scope checks, balance/market validation, venue signing, durable idempotent order reservation, order ACK reconciliation, owner-level kill switch, audit ledger, observability.
- **Bot team (other development branch):** algorithms/strategy selection, forward verified signals, Decision ID origin, position sizing and independent capital/risk proofs, strategy performance, Helix orchestration and trading cadence.
- **Release manager:** independently verify both halves before integrating a *new server-only* bridge. Do not merge a paper strategy loop by direct import into browser components.

## Mandatory LIVE order authority (planned, NOT implemented)

The bot engine must send a **server-issued** execution proposal to the future private Charts controller, never a direct user API order. Required evidence:
```ts
type ProposedRealOrder = {
  ownerId: string;               // verified Charts Auth owner UUID
  exchangeAccountId: string;     // owner-scoped Charts vault row
  decisionId: string;            // backend-issued, immutable decision UUID
  strategyVersion: string;       // verified strategy hash/version
  pretradeRiskReceiptId: string; // independent Risk Firewall signed receipt
  portfolioSnapshotId: string;   // recent verified account and orders state
  sourceBarClosedAt: string;     // real closed candle / source observation
  decisionObservedAt: string;    // not a future timestamp
  expiresAt: string;             // freshness/replay deadline
  idempotencyKey: string;        // unique per economic order intent
  market: "spot";
  symbol: "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
  side: "BUY" | "SELL";
  quantity: string;
  limitPrice: string;
};
```
This is a proposed interface, **not an authorization mechanism** by itself.
The private controller must verify the bearer/service identity, signature,
immutable persisted risk receipt, current portfolio and account state,
closed-bar provenance, risk budgets, freshness, and key ownership on the server.
It must not trust these fields just because the bot provided them.

## Exchange response protocol

1. Guard: owner/venue, plan/permission, strategy/decision risk evidence, market
   metadata (price tick, quantity step, min order), live equity / current positions,
   free balances, account permissions, and circuit breaker. Reject if any unknown.
2. Durable *one-time* reservation keyed by idempotency key (atomic owner lock).
3. Fresh 3-second quote + 10-second venue filters + 2-second balance check.
4. ONE signed IOC request. Never retry after timeout or uncertain ACK.
5. Persist ACK/REJECTED/UNKNOWN immediately. ACK != fill.
6. Query exchange by client-order ID; use private fills stream and trade history for
   eventual agreement between bot positions, venue positions and internal ledger.
7. If mismatch, loss limit, invalid source or broken private stream: HALT account
   and alert operator. Cancel or reduce exposure only under separately audited workflow.
8. Every execution output is an **outcome** linked to Decision ID / strategy version,
   not a historical strategy optimization observation.

## What exists now

- `/api/charts-live`: user-authenticated testnet-only UI endpoint. Browser LIVE
  requests are explicitly denied even if server flags change.
- `src/lib/veto-charts-spot-venues.server.ts`: Binance, Bybit, OKX spot endpoints.
- `src/lib/veto-charts-live-execution.server.ts`: owner encrypted credentials,
  atomic reservation, venue rules, fresh funds, one-shot exchange submit,
  reconciliation and emergency account stop.
- LABS2 Supabase: isolated exchange vault / ledger / rate limit tables applied
  on 2026-11-15; see `V193_LABS2_EXCHANGE_DB_APPLIED_20261115.md`.
- `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false`: source-hardlocked until final QA.

## Real-money release gates not yet complete

- Bot provenance / risk proof verification bridge and operational cron/worker.
- Venue sandbox tests with real testnet keys + partial fills & reconnect/restart.
- Real-region venue key permissions/IP allowlist, API symbol filters and account
  modes, withdrawal-disabled evidence and exchange ToS/region checks.
- Order reconciliation after IOC partial fills and 5xx/timeout; private WS streams.
- Portfolio-wide risk budget, drawdown/daily loss, emergency cancel/flatten policy.
- Independent security review of SSR, memory boundaries, keys, RLS and user A/B.
- Render Nitro SSR deployment and smoke tests; current main domain may still be
  static (not verified here). No finance feature should ship on a static-only host.

**Acceptance rule**: no external user real-money execution until every gate
is evidenced. Paper and read-only launch do not depend on LIVE trading approval.
