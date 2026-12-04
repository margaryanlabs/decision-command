# COP-001 — Integration inventory (2026-12-01)

Status: PARTIAL source audit; production metadata verified via Render; no deployment or merge. No claim of complete runtime acceptance.

## Immutable baselines
- main: 5b2351317f6ea7721cfd55e0d6f90cdc26f3ac05
- Charts #765: a9a2cf6de27505abe5bf2fa5bca1b009e0cab607
- AI #982: 4f145a8962156d2873ec65810d5fd11c76e115b0 (this branch parent)
- AI vs Charts: diverged, AI 36 ahead / 23 behind, common ancestor 22b42bda6968c0d4983febc237d1f11251d7e6c0.
- Mobile #983: 7a07b85dadd670ff672394cdd97018b254b8b458, isolated shell; no real AI/device acceptance per PR.
- EYE #969: 7d728037cf125b0b116bfc636dfac0cbeaaf7381
- HELIX #965: bdc9fbefbb09de691ff492bbbf5303459d9c5f4a
- AI activation #964: fd1d464b90de659d7fdaecb5534a83bf619a5769

## Render observations (read-only)
- veto-charts-live: LIVE 6c9e3d3665e25968b3d7259a1e8e38e7c5195022 / dep-dc75f3u8bjmc73f4velg. Two subsequent builds failed (dep-dc75hgp5efls73fb719g and dep-dc764840916s73en1qq0). Do not promote release head.
- Existing Research Worker: LIVE afeb0219214bc839104d109578fba94e0820f70d / dep-dc6sp00m7kps73amb6fg.
- Existing private API: LIVE 64f08ccfdee3f151187ea38440e8a265f6cfeb96 / dep-dc75gs95efls73fb52e0.
- AI Node QA: LIVE 4f145a8962156d2873ec65810d5fd11c76e115b0 / dep-dc761g59el5s73chbda0. Prior PR reports synthetic QA, not consumer auth or benchmark.
- LIVE status means deployed service, not proof that a particular feature is enabled or healthy.

## Reuse map
Inspected directly at AI QA baseline:
- src/domain/veto-ai-chart-integration.ts and services/veto_research/veto_research/chart_integration.py: chart-intelligence-v1, authenticated POST /api/veto-synapse action chart_intelligence. Exact scope restricted to Binance.US spot BTC/ETH/SOL USDT 1h, exact closed anchor; cross-source reference explicitly separate. Replay rejected. No overlays, watch creation or execution authority. Do not silently map 4h to 1h.
- services/veto_research/veto_research/contextual_agent.py: bounded tool selection (market/challenge/macro/memory/sentinel/microstructure); verified immutable market artifact reconstruction; external planner public-scope restrictions. Reuse, do not duplicate.
- services/veto_research/veto_research/scenario_sentinel.py and src/domain/veto-ai-sentinel.ts: persistent actor-scoped watch, idempotency, quota, transactional publication, confirmed contiguous closes, cancellation, overdue/disabled statuses. 1–24 hour horizon, BTC/ETH/SOL; IN_APP_READ_ONLY. Extend this mechanism; delivery outside app, generalized triggers and enabled production runtime remain unverified.
- docs/chart-professional-v2/ARCHITECTURE.md: data owns observations, intelligence owns deterministic objects, renderer owns viewport/selection, workspace owns cross-panel layout. Reuse existing renderer.
- docs/charts-release/PCC_05_AI_HANDOFF_20261130.md: existing operator boundary, consumer API and per-request consent not approved; asset-only navigation is not private context sharing. Preserve operator/Synapse restrictions.

Identified by PR paths, deeper audit still required:
- Financial Memory, Hypothesis Book, Market Regime, Global Context, worker: #964; Decision Memory, Risk Budget/Firewall, Watch Center, AutoCharts, Market Structure, Time Machine, Strategy Lab: Charts lineage, inspect current owner modules before adding adapters.
- EYE evidence passport/global context: #969. HELIX risk observer and worker boundary: #965. No trading execution access.
- Mobile chat-state and navigation: #983. Advanced Intelligence LABS / Model Gateway: separately inspect actual PR contracts before integration.
- No separate watch database, model gateway, rendering engine, worker or memory store.

## COP-002 first tranche
Client-only request lifecycle adapter around the existing chart-intelligence-v1 contract. Exact scope retained; no API widening. Require caller-generated request IDs; generation guards stale replies even when chart returns to same symbol. Follow / Pin / Independent mode; independent mode carries no chart request. No per-tick networking, user PII, credentials, orders or paid calls. This is not a full snapshot contract or UI.
Next: inspect remaining owner APIs; reconcile current Charts and AI revisions manually; consumer capability gate and consent; extend typed object snapshots with source provenance and point-in-time safeguards; integrate existing panel manager. Do not mount adapter in production yet.

## Gates
Exact integrated TypeScript/Node build, two-user auth/RLS, actual 4h evidence, replay source cutoff, notification delivery, device and performance acceptance NOT RUN. No production release without gates and owner authorization. Branch based on QA to reuse existing API; PR targets AI integration branch, not main/production. 
