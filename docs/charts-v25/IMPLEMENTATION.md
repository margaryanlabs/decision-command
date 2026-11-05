# VETO ONE V25 — Precision Terminal

Base: V24 #717 `bdc5808e2fdd50909477e7efd69d64a226776ce5`
Review: draft #718; no main merge, production rollout, DB migration, or trading API changes.

## Implementation
- The design system is a **single scoped V25 CSS layer**, imported after the existing
  V18 composition and V19 black/white theme. Actual SVG geometry is preserved.
- System/Inter fallback typography, tabular numerals, platinum/neutral surfaces,
  more structured chart-first hierarchy and cleaner evidence/Inspector/Replay.
- Responsive design at narrow mobile, ordinary mobile, desktop, and collapsed/focus.
  Explicit grid reset prevents the inspector from stealing width after collapse.
- The hero makes its actual last closed-bar UTC capture time visible. This is
  *not* a live-tick ticker or a source latency promise.
- Candle A/B shortcut: focus the SVG chart, Shift+Left/Right selects a historical
  closed candle *within the visible observed window*, A pins it as comparison
  anchor, Escape clears. Interactive chart subcontrols have their own keys.

## QA state / next gate
- Structural static checks of change scope and CSS brace balance.
- Unit test source added for strict observed-candle keyboard bounds.
- **Not yet verified:** full npm install/build, TypeScript, Chromium screenshot
  comparison at 360/390/768/1440/1920, physical Android touch/WebView,
  reduced-motion + screen-reader audit, Render V25 build/deploy.
- The existing isolated V23 Render URL points to V23 until a separately verified
  exact V25 deploy; it must not be labeled V25.
- Release blocker: GitHub Actions `startup_failure` means automated build status
  is not a trustworthy indicator of code quality or successful QA.

## Product quality acceptance
1. Plot remains the primary screen on 360px Android, chart tools stay accessible.
2. A/B reference is visually obvious; all values arise from closed prefix only.
3. Closing Inspector truly returns horizontal space to the graph at desktop widths.
4. No clipping of hero quote, time, mobile dock, Replay and input keyboard.
5. Contrast and focus indicators remain visible in **both** black and white modes.
6. Chart selection, drawing, scenarios, history, and Ask preserve causal source
   semantics. Source failure must abstain rather than fabricate market values.

## V25 mobile ergonomics correction
- The canvas now uses a viewport-proportional portrait height with a 405px
  minimum, down from 490px. At ordinary phone heights this brings more chart
  actions above the fixed dock, while dedicated Focus mode stays taller.
- The Ask VETO composer hides the fixed navigation dock while focused, and the
  modal sheet may occupy that released safe-area space. Both changes require
  on-device virtual keyboard QA before production approval.
