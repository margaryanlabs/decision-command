# VETO Chart Professional V2 — NEXT inventory

Code baseline: `72e3b839ede90e19c2849a10562b2885a4c1a996`. This is the CEO Premium Terminal Phase 14 inventory, not a new release scope, competitor feature audit or production acceptance.

## Status vocabulary

- EXISTS: directly identified implementation of the named core experience, not proof of runtime or commercial readiness.
- PARTIAL: code for a subset, prototype or adjacent product; full named capability not established.
- MISSING: no implementation found after scoped review; never infer absence from a filename alone.
- VERIFIED: current integrated build/browser/server evidence appropriate to the capability. None awarded in this source audit.

## Traceability

| Capability | State | Source evidence | Boundary / gap | Priority | Acceptance requirement |
|---|---|---|---|---|---|
| Smart Watchlist | PARTIAL | src/components/charts/veto-market-picker.tsx; src/domain/veto-charts-watch-center.ts; src/components/charts/veto-charts-v127-watch-center.tsx | Favorites/recent and source-bound condition watch exist. Unified ranked watchlist with freshness, reason and explicit opt-in is not established. | P1 | Show source, age and reasons; preserve exact venue/market identity; local-only vs server status explicit; no unverified notifications. |
| Market Brief | EXISTS | src/components/charts/veto-charts-context-panel.tsx (data-vcd-market-brief) | Existing Overview/conditions and chart-slice facts. No claim of cross-asset macro intelligence. | P0 verify | Open directly; render actual source receipt, invalidation, uncertainty and no-data states in both themes/languages. |
| Decision Evolution | PARTIAL | src/domain/veto-charts-decision-delta.ts; src/components/charts/veto-charts-decision-delta.tsx; src/components/charts/veto-charts-prospective-memory.tsx | Reconstructed earlier/current closed prefixes and prospective receipt review are separate. Full chronological decision lifecycle not established. | P1 | Immutable event identities and exact cutoffs; distinguish reconstruction from recorded decisions; no hindsight leakage. |
| Object Focus | EXISTS | src/domain/chart-viewport.ts (chartObjectFocusViewport); src/components/charts/veto-charts-experience.tsx | Existing exact-time anchor focus, inspector and explicit recentering; full secondary-pane parity remains open. | P0 verify | Selected object focus does not move chart unexpectedly; explicit recenter uses observed anchors; preserve per-pane state. |
| Smart AutoScale | PARTIAL | src/components/charts/veto-charts-canvas.tsx (visible bounds, priceZoom) | Visible OHLC and forming/mid bounds exist. Evidence-aware, opt-in fitting policy and hysteresis not established. | P1 | No clipping or fake geometry; stable under live ticks, pan/zoom and replay; benchmark before changing scale logic. |
| Saved Workspaces | PARTIAL | src/domain/chart-workspace.ts; src/components/charts/veto-chart-workspace.tsx; src/components/charts/veto-charts-experience.tsx | Browser-local 1/2/4 configuration autosave/read-back exists. Named workspaces and cross-device sync not established. | P1 | Local reload recovery first; explicit named snapshots and ownership/version/conflict rules only in separate approved scope. |
| Compare Assets | EXISTS | src/components/charts/veto-chart-workspace.tsx; src/domain/chart-relative-performance.ts | Multiple observed market panes and relative closed-return comparison exist; source and interval constraints remain. | P0 verify | Verify source identity, matched historical cutoff, relative-return calculation, unavailable/stale states and active pane controls. |
| Share Analysis | PARTIAL | src/components/charts/veto-charts-context-panel.tsx; src/components/charts/veto-charts-experience.tsx (copyEvidence/exportEvidence); src/lib/chart-plot-export.ts | Evidence copy/JSON and plot export exist. Reproducible share link with privacy controls not established. | P1 | Versioned evidence export, opt-in redaction; immutable receipt with as-of, no private account or drawings exposed by default. |
| Contextual AI | PARTIAL | src/components/charts/veto-charts-context-panel.tsx (askChartEvidence, guardReplayRecordedHistory) | Chart-slice evidence assistant and guarded authenticated archive lookup. No claim of trained proprietary model or universal AI. | P1 | Cite source and cutoff; abstain on missing evidence; test replay isolation and archive ownership; measure grounded answer accuracy. |
| Sentinel | PARTIAL | services/veto_sentinel/worker.mjs; src/components/charts/veto-sentinel-journal.tsx; docs/charts-v57/AUTONOMOUS_SENTINEL.md | Worker and public journal implementation exist. Current running service, 24/7 health and personal notifications not verified. Existing documented scope BTC/ETH/SOL. | P2 | Owner-approved infra only; measure uptime, heartbeat, disconnect gaps, idempotency and actual notification delivery; no order authority. |
| Historical Twin | PARTIAL | src/domain/veto-decision-twin.ts; src/domain/veto-charts-decision-delta.ts | Decision Twin compares pre-frozen direction with four later closed bars; historical reconstruction exists. Historical analog search over regime-matched episodes not established. | P2 research | Define similarity and eligible history before evaluation; point-in-time dataset, held-out tests and uncertainty; separate market move from realized P&L. |
| Personal Edge | PARTIAL | services/veto_intelligence/veto_intelligence/personal_edge.py; services/veto_intelligence/tests/test_personal_edge.py; db/migrations/20260827_v109_personal_edge.sql | Research code in Intelligence, not established as integrated Charts capability. Minimum sample and account separation matter. | P2 research | Separate product/data boundary; explicit consent and owner isolation, sample thresholds and out-of-sample validation; no automatic leverage or orders. |
| Counterfactual Engine | PARTIAL | services/veto_intelligence/veto_intelligence/counterfactual_simulation.py; education/research/h019-costed-abstention-counterfactual.md; src/domain/veto-decision-twin.ts | Costed hypothetical simulation exists in Intelligence; narrow directional Twin in chart domain. No integrated commercial counterfactual engine verified. | P2 research | Prespecified assumptions, actual closed data, transaction costs and gaps, no realized savings claim; isolate from execution and validate against baselines. |

## Release sequence (proposed, no delivery dates or paid resources)

P0: finish existing Market Brief, Object Focus, Compare Assets and the original V2 acceptance. Preserve all existing chart modules. No new roadmap feature is a condition to add scope to the current release. Fix demonstrated P0 defects and collect exact SHA evidence.

P1 after V2 owner acceptance: unify Smart Watchlist / Decision Evolution around a source-backed event timeline, complete local workspace and share receipts, then evaluate Smart AutoScale and contextual evidence assistance. Each must demonstrate a measurable workflow gain and pass freshness, privacy, causal Replay and device gates.

P2 research only: Sentinel operational reliability, Historical Twin, Personal Edge and Counterfactual Engine. No product claims until scoped research and independent validation. Intelligence services/databases remain isolated from Charts; no credentials, migrations, server activation or real orders in this package.

## Differentiation hypotheses (not uniqueness claims)

- Explain → challenge → decide → observe: reduce time from chart object to traceable conditional scenario and explicit invalidation. Measure scripted journey plus real trader study; compare against identical competitor tasks only after fresh external research.
- Decision evolution: measure completeness of recorded vs reconstructed history, not profitability. Validate exact cutoff and provenance for every state transition.
- Personal research: demonstrate incremental out-of-sample value versus fixed baseline after cost assumptions, not guaranteed returns. No live execution authority.

## Acceptance boundary

This inventory intentionally makes no claim that competing products lack these features. No current external competitor benchmarking was performed in this package. All entries remain unverified at the current integrated preview SHA. Preserve package 08–10 open browser, performance, physical-device and persistence receipts. Production HOLD.
