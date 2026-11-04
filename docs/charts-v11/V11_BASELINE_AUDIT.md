# V11 baseline audit

Date: 2026-11-04. Canonical draft PR: [#704](https://github.com/margaryanlabs/decision-command/pull/704).
Audited remote HEAD: `6861edfb5ddd8e519b2693e268ecc76da4c388a8`.
Branch: `feat/veto-charts-v10-hybrid-20261103`. Fresh checkout had no local diff.
Root AGENTS.md prohibits rewriting published history; all work uses additive commits.
PR #703 remains an independent alternative. No merge, main or production changes.

## Reality matrix

| Capability | State at audited HEAD | Evidence / next work |
| --- | --- | --- |
| Shared `/charts` and `/veto-charts` | Implemented | Both mount the real VetoChartsExperience; review mounts the same component |
| Deterministic objects, source IDs, causal confirmation | Implemented | chart-intelligence.ts; no replacement registry needed |
| Clean / Intelligence / Forensic | Implemented | Four prioritized automatic objects in Intelligence; enabled layers and selection retained |
| SVG coordinates, OHLCV, RVOL, crosshair, pan/pinch | Implemented, partial QA | Memoized geometry and label collision layout exist; crosshair leave browser assertion fails |
| Direct A/B drawing edits, Undo/Redo, per-market storage | Implemented, partial QA | Pointer/touch/keyboard handles exist; Undo numeric editor browser assertion fails |
| Evidence Passport / Why this line | Implemented, needs discoverability | Existing inline brief, anchors, source/method, invalidation and Inspector use canonical IDs |
| Replay 1/2/4x, formation, before/after | Implemented | Closed-prefix reconstruction, frozen session, separate hindsight comparison |
| Scenario conditions and local Watch | Implemented | Conditional boundaries; page-open local watches; no push or outcome claims |
| Rule-based Ask VETO | Implemented | Source/context action guards; server provider seam, no connected LLM |
| Memory recovery, Radar, Decision Delta | Implemented | Local raw archive protection; research remains reconstructed, not strategy performance |
| Institutional visual system | Partial | Correct base palette, excessive 7–9px text, 64px command + 94px market row |
| Desktop Inspector control | Partial | Separate chart focus exists; no independent collapse control in default rail |
| Mobile composition | Implemented, refinement needed | Native geometry and dock; analysis is an inset overlay, not an anchored bottom sheet |
| Area-aware density / physical device profiling | Partial / missing | Four-object policy exists; no measured physical-device bottleneck justifying engine migration |
| FVG/channels/ATR zones/verified MTF | Missing | Do not introduce unvalidated structures during visual work |
| Render interactive preview | Blocked previously | Confirmed My Workspace; inventory has no decision-command preview; existing screenshot services use another repo |

## Current baseline checks (not historic V10 claims)

- `npm ci --cache /tmp/veto-v11-npm-cache --no-audit --no-fund`: passed. Explicit cache path is required because the default home cache is outside writable roots.
- `npm run test:auto-charts`: 123/124 passed at audited HEAD; Scenario Watch test omitted its `auditConfirmedScenarioWatch` import. After import repair: 124/124 pass.
- `npm run typecheck:charts`: failed with 42 TS4111 errors in chart-analyst-tools.ts and chart-memory.ts. Strict bracket access repairs pass without weakening TypeScript settings.
- `npm run build:charts-render`: passed at baseline. Build success alone did not reveal the typecheck/browser failures.
- Review Playwright using system Chromium 155: 8/11 passed, 3 failed. Failures: crosshair leave label, Undo numeric editor synchronization, malformed conflicting duplicate price accepted as READY.
- GitHub run `41757597666`: completed / startup_failure, **zero jobs**. This establishes no test result and does not prove a billing cause.
- Full bundler/application gate is recorded separately in VALIDATION.md after execution.

The initial three browser defects are corrected before Phase 1: hover presence controls the timestamp label, canonical anchor changes synchronize the editor before paint, contradictory closed-bar versions are rejected before malformed-price filtering. The latter is scoped to the Charts normalizer; shared market fetch/backend code is untouched.

## Responsive baseline

All images use the actual built React review component with the committed real Hyperliquid BTC/4H capture and its original pinned capture clock. These are **QA replay data**, not a claim of current market prices. Product code has no fixture fallback.

| Width | Chart top / height (CSS px) | Screenshot |
| --- | --- | --- |
| 360 | 312.75 / 440 | [before](screenshots/before-360.png) |
| 390 | 312.75 / 440 | [before](screenshots/before-390.png) |
| 768 | 271.75 / 480 | [before](screenshots/before-768.png) |
| 1440 | 321 / 540.8 | [before](screenshots/before-1440.png) |
| 1920 | 321 / 650 | [before](screenshots/before-1920.png) |

No document overflow detected in baseline capture. Physical Android / Telegram WebView unavailable; browser touch emulation is not a substitute.

## First implementation priority

Keep the SVG/domain architecture and existing storage keys. Compact the command/market/tool rows, raise operational text sizes, normalize semantic and motion tokens, add a real Inspector toggle, anchor the mobile sheet, and provide a canonical-object Why this line entry point. Preserve chart viewport through selection and Inspector changes. Re-run current-head regression/browser/build gates and retain before/after evidence.
