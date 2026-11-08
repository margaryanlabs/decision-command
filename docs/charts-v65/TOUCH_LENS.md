# VETO Charts V65 — Touch continuity & full Lens evidence

## Scope and motivation
Stacked review branch on V64. This is a narrowly scoped follow-up to the user's Android video critique, not a reimplementation of the chart or market engine.

### Gesture correctness
- A pan viewport scheduled for the next requestAnimationFrame can be lost when the second finger starts pinch before the frame commits. The chart now snapshots the scheduler's latest intended viewport, flushes the pending pan exactly once, and starts pinch anchored to that viewport. No rounded future/predicted candle data is created.
- Extra third touch no longer resets the two-finger gesture baseline.
- Android WebView pointer-capture failures are guarded, allowing the gesture to retire safely instead of throwing.
- On pointer-up, tracked pointers are always removed before honoring scenario overlay taps. Without this, a retargeted pointer release could leave a phantom touch and block the next pan.
- Existing diagonal swipe and keyboard controls remain; this change deliberately does not implement kinetic/inertial panning, which would complicate deterministic candle alignment.

### Lens
- The optional mobile VETO LENS proof card can expand from its existing two-line preview to the complete source-backed conclusion and invalidation.
- Expanded proof is scrollable, bounded by the viewport and remains above the bottom dock. Full Explanation/All Evidence remains an explicit secondary action.
- Opening another mobile inspector sheet retires an old Lens hint instead of reappearing on dismissal. Desktop inspector behavior stays unchanged to preserve V58 tap-to-prove.
- No automatic panel activation or fake decision recommendation.

### Invariants
OHLCV, displayed source price and source of truth, market identity, S/R and Fibonacci calculations, BOS/SHIFT validity, scenario confirmation, Replay, drawings and saved observations have unchanged semantics. The new scheduler snapshot is UI-only. This release does not create trading signals, orders, probabilities, synthetic time bars or background monitoring.

### QA / blockers
- Unit script: `npm run test:charts-touch-lens-v65` — pending-pan capture, exact pinch rebase, stale-frame cancellation, read-only snapshots, UI contracts.
- Chromium script: `npm run test:charts-touch-lens-browser-v65` — captured Hyperliquid candle fixture; 390px Android-emulated pan→pinch and touch-focus behavior, 390px/1440px Lens expand/collapse, no runtime exceptions.
- Both are wired into review and production QA commands. They **have not been fully executed in the connected repo** until CI/preview is available.
- Prior PR V63/V64 browser gates also need to pass against the exact full stacked branch. Manually test Samsung Chrome and Telegram WebView because synthetic Chromium touch alone does not cover real hardware pointer capture.
- The provided GitHub connector can write source and report CI but cannot execute the full project test command. Do not represent a code review or a PR as a green build. No production merge/deploy performed.

### Out of scope
Additional mobile performance profiling, chart animation curves, optimizing large Market Memory, a redesigned AI conversation UI, production release and deployment are separate projects.
