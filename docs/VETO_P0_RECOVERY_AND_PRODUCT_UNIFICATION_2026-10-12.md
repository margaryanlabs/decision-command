# VETO — market-data recovery and product-unification roadmap
Status: **P0 implementation draft**, not a production recovery certificate.
Baseline: 2026-10-12. Repository: `margaryanlabs/decision-command`.
No exchange API permissions, trade execution, RLS, risk thresholds, model promotion or unvalidated cross-venue inference are changed by this P0 PR.

## Production incident: measured facts

- Railway `veto-intelligence` reported a running process, but Supabase `public.veto_runtime_health_latest` reported `DEGRADED`.
- Latest persisted main market event: **2026-10-11 15:12:00 UTC**; last main decision signal ~15:11:25 UTC. Heartbeats continued on 2026-10-12.
- Railway recorded repeated `bybit-trades-flush`/`bybit-books-flush` timeouts, `market-score` SQL/cancel errors, and dropped stream connections around the incident.
- Venue-health projection classified Bybit `ACCESS_RESTRICTED` (HTTP 403), Binance `ACCESS_RESTRICTED` (HTTP 451), and several Deribit venues `QUARANTINED` (HTTP 503); these are separate provider observations and **not proof** that websocket authentication alone caused the incident.
- Kronos freshness does not confer authority on stale `VETO_CORE` evidence. The product must remain **fail-closed**.

## P0A — implemented in this draft

1. **Backpressure:** failing trade/liquidation writes now use bounded timeouts and exponential retry spacing instead of retrying every 250ms. Buffered events are retained to the existing bounded queue; orderbook state keeps the newest pending snapshot. The retry remains at-least-once and must be deduplicated downstream when replayed.
2. **Critical ingestion checkpoint safety:** per-(venue,symbol,feed) serialization removes races between in-memory pending counters and their database acknowledgements. Critical pool admission now has an eight-second bound.
3. **Source timestamp health gate:** the worker's runtime freshness now uses the original primary Bybit trade/book observation time capped by the receive timestamp. A delayed write ACK or new auxiliary ingestion event can no longer masquerade as fresh source evidence.
4. **Per-asset evidence integrity:** readiness requires both trade and orderbook observations for every configured primary instrument, never merely the newest checkpoint from a single liquid symbol. Oldest required timestamp is the conservative health boundary.
5. **Source/ACK observability:** periodic worker telemetry separates received websocket packets from persisted event ACKs, retry backlog and bounded-queue evictions. It cannot grant trading authority.
6. **Provider restrictions:** explicit HTTP 403/451 websocket handshake failures back off instead of retrying every two seconds. No geographic bypass is attempted.
7. **Trustworthy user messaging:** authenticated workspace banners show the timestamp of the last persisted main VETO market event when the main worker is degraded. A healthy process heartbeat is not presented as a current trading recommendation.
8. **Regression tests:** simulated write failures, hung book delivery, restricted provider, and concurrent checkpoint persistence—no keys, trades or database changes.

## P0B — verification and release gates

- **Checked 2026-10-12:** Vercel preview passed mandatory scoped Python 3.12 regression suites (collector, ingestion checkpoint and runtime health) in a throwaway dependency venv; Python compilation, TypeScript typecheck and frontend build also passed.
- Full Python suite still needs running on the reviewed Railway worker build. Scoped passing tests do not prove upstream Bybit access or production recovery.
- Run the complete `python -m unittest discover -s tests -v` from `services/veto_intelligence` on a Python 3.12+ environment and fix failures.
- Run `npm run prebuild && npm run build`, then `npm run test:runtime` and the focused UI contract suites; review Vercel preview.
- Confirm delayed replay events cannot promote a stale heartbeat to LIVE; check source-observed timestamps separately from received/ACK timestamps.
- Confirm Railway worker is the **single DB-lease leader** and compare its `/healthz`, `/readyz`, `/market-readyz` reports. `/readyz` can accept a handoff standby; it is **not** market freshness proof.
- Inspect websocket trades/book payload reception and persistence separately: Bybit handshake and data delivery, ClickHouse ACK, PostgreSQL checkpoint ACK, `market_state_latest`, `trade_admission_latest`.
- Profile Supavisor pool wait time and query plans under simulated high background load; a `READY` deployment by itself does **not** certify recovery.
- Establish candidate exchange fallback per *instrument, contract type, feature coverage and provider terms*. Never feed spot into perpetual-risk calculations, never promote an auxiliary venue automatically into the primary admission engine.
- Verify all 10 production assets have new persisted market timestamps **after deployment**, fresh safety and admission observations, and fail-closed decisions on missing evidence.
- Confirm no artificial provider-success / fake values / stale-quote `LIVE` badges. Record a 60-minute monitored stability window: market freshness, DB timeouts, dropped flushes, provider error rates, and frontend states. Roll back if critical regressions occur.
- Review source/data-rights compliance, licensing and any potential count duplication in at-least-once raw retries before productizing dataset numbers.

## P1 — finish existing features (after live pipeline is trustworthy)

| Capability | Present | Required proof of done |
| --- | --- | --- |
| Markets / Asset detail | UI, canonical asset selector, markets and venue evidence | Current price/context separate from VETO admission; responsive states for missing, stale, denied and partial sources. |
| Risk Firewall | Logic and UI | User-visible deterministic reasons, invalidation, exposure limits and zero live execution on unavailable evidence. |
| Decision Memory / Outcome | Historical decision/outcome records | One replay timeline with source timestamps, sample sizes, counterfactual caveats and charts. |
| Portfolio / Connections | Pages and read-only connectors | Account onboarding, owner-scoped RLS and empty state; never claim connected without verified account data. |
| Trading Agent | Modes, safety controls, bot UI | Tested Paper-only loop, distinct READ_ONLY/LIVE governance, server control receipts; no live switch from client localStorage. |
| Paper Lab / Forward Paper | Existing research/paper prototypes | One coherent paper workspace; clean line between historical replay and prospectively timestamped virtual fills. |
| Research / Alpha Factory / FIO | Multiple workspaces and recorded evidence | Consolidated index, experiment status, researcher-only controls, source provenance and honest `RESEARCH_HOLD` labels. |
| Kronos / FinGPT | Separate providers | Show per-provider/asset freshness, no silent blending into authoritative core; require validation before promotion. |
| VETO AI / MCP | Explanation components and read-only integration | References exact persisted records; reports missing data; no fabricated executions or privileged live commands. |
| Academy | Many lessons and labs | One learning path and working progress/quiz/results, not a parallel navigation tree. |
| Auth / Payment | Built screens and integration code | Real browser journey and webhook/entitlements verification with customer-safe idempotency. |

## P2 — product unification, no new isolated pages

Target contract: **one selected asset · one trusted state · one decision/risk explanation · one historical evidence trail**.

- Primary destinations: **Overview / Markets / My Trading / Research / Academy**. Operations/Model Governance/System Health nested and entitlement-aware.
- Overview: current active asset, market/source health, one decision (or unavailable), top three reasons, chart and next valid action. Progressive disclosure for professional details.
- Common entity identity: `asset + venue + spot/perp + source timestamp + decision version`; prevent cross-page mismatches.
- Three complexity levels: Simple, Professional and Research, sharing data and permissions.
- Use a single design-token system; eliminate cumulative visual overrides after a page-by-page visual QA pass.
- Explicit product lifecycle badge per capability: **Live / Partial / Experimental / Requires connection**. Never conflate a route or draft PR with a functioning production feature.
- Document every screen's purpose and one primary task; archive duplicates rather than deleting existing user evidence.

## Release gate

Production is restored **only** when main-market freshness is current, exchange/venue restrictions are accurately shown, ten-asset verified persistence is visible, and user-visible decisions remain blocked when mandatory evidence is missing. A green heartbeat, Vercel READY, old dataset size or fresh Kronos row does not satisfy this gate.
