# VETO Charts V46 — Mobile Experience & Premium Polish

Date: 2026-11-06. Stacked from V45 launch-readiness (PR #721).
Source: user's 53-second Android screen recording of the isolated V45 Render preview. Source footage covers chart interactions at 00:00–00:20, market search/appearance 00:20–00:26, VETO NOW/scenarios 00:27–00:38 and Ask VETO/Market Memory/navigation 00:39–00:53.

## Real changes

- **LENS, not a chart-obscuring popup**: on touch widths <=900px, a selected market object's short cause/evidence card anchors above the bottom navigation. Conclusion is limited to two visible lines, the invalidation rule to a compact summary, with a direct **Full evidence** action to the existing provenance inspector. Existing source/confirmed pivot/closed-bar logic remains unchanged.
- **Analytical drawer**: accessible 3-stop sheet remains (peek/half/full); explicit expand/collapse button, 42px+ horizontal swipe tabs instead of five squeezed tiny labels, larger title/scroll area and keyboard-aware interaction. Each new open starts at half rather than accidentally inheriting a previous full-screen setting.
- **Ask VETO**: clear suggestion label, horizontal finger-sized prompts, larger 16px composer, structured source-backed evidence text retained. Interface still declares rule-based mode; it does **not** claim a connected LLM.
- **Market Picker**: larger mobile search field and results; no fake new market feed, source identity preserved from V44.
- **Watch**: easy-to-scan 3-step onboarding (choose verified threshold → set closed-candle confirmation → start in-page checks). No claims of server push or 24/7 background monitoring.
- **Light theme**: independent light contrast pass, stronger chart ink colors, legible text/touch targets, balanced dark/white themes.
- **Label integrity**: remove hard-coded "/ USD" from the Analysis/Ask header when the selected market is a spot ID or a non-USD pair. The actual verified catalog name remains in the main market picker.
- **Accessibility and comfort**: sensible 38–49px control sizes, reduced-motion support, sticky Ask composer, independent sheet scrolling, no core chart model changes.

## Validation

- `tests/veto-charts-v46-mobile-ux.test.mjs`: seven source/UX contracts, isolated current-GitHub-source V8 execution passed 7/7.
- `tests/veto-charts-v46-mobile-browser.mjs`: real Chromium assertions for 390px and 1440px; pinned source fixture only, source integrity preservation across theme toggles; verifies LENS bounds, chart-safe drawer, scrollable tabs, expand/collapse, Evidence, Ask input and React errors. The browser test must actually run on the release candidate.
- Both new suites are added to the exact-HEAD production QA command; source-only pass is not a substitute for real browser and Android acceptance.

## Rollout boundary

- Keep V46 a stacked DRAFT PR; do not merge to main or deploy production based on a prettier screenshot.
- Temporary isolated Render visual review can be refreshed only with the matching V46 tree. Archive the earlier V45 reviewed version first.
- Backend features, Supabase/Neon procurement, billing, payments, live orders, user data, Watch scheduling and server storage are unchanged.
- Still required for launch: complete full native QA, physical Android touch/IME/legibility check, data source failure handling, legal operator and database staging signoff.

## V46 live Render visual validation — 2026-11-06

Render isolated visual review (NOT production): `https://veto-charts-v10-review.onrender.com/`.
- Service `srv-dblb9l59el5s73cheih0`, deployment
  `dep-dbmv2pvf3r2c73bn844g`, source commit `8c5c06c`
  (source tree copied from the V46 preview branch).
- Render reports **live** and the site loads external real BTC/Hyperliquid
  verified closed bars. Privacy route loads directly.
- The dedicated native V46 TypeScript check **PASS**;
  `tests/veto-charts-v46-mobile-ux.test.mjs` **7/7 PASS**;
  real Chromium `tests/veto-charts-v46-mobile-browser.mjs`
  **PASS at 390 and 1440 px**.
- Existing long Chromium `tests/veto-charts-v11-browser.mjs`
  **PASS at 360, 390, 768, 1440 and 1920 px** after correcting its
  old source disclosure click expectation and V19 light-ink constants.
  The updated light paints were checked against a white background:
  green `#08735e` = 5.79:1, red `#ad364b` = 6.17:1.
- Browser probe receipt: `browserProbe.verdict: PASS`,
  `productionQa: NOT_CERTIFIED`. The Render review has not executed
  the entire `npm run qa:charts:production` script, device-specific
  real Android QA, live Watch 24/7 (not implemented), or Supabase
  staging and legal/operator checks.
- Previous V45 visual source archived at
  `archive/veto-charts-v45-review-pre-v46-20261106`.
  V46 release PR remains draft and is not merged to `main`.

Next review: obtain a fresh Android screen recording focused on selecting
a chart line (bottom LENS), expanding the analytical panel, swiping tabs,
Ask VETO, Watch 3-step setup, mobile market search, and light theme.
