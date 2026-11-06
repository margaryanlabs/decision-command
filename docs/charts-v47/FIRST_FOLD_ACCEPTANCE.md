# VETO Charts V47 — First-Fold Clarity & Scenarios

Status: Draft feature branch, stacked on V46 (PR #722). Date: 2026-11-06.

## Mobile issue addressed

The actual V45 Android screen recording and subsequent V46 review identified too much second-tier market information competing with the source chart and the conditions a trader wants to inspect.

V47 deliberately reduces first-fold complexity **without deleting or inventing analytics**:

1. **Primary fact:** the existing VETO NOW source-backed observed structure, current verified close timestamp and nearest scenario boundary remain immediately visible. Source safety, Replay guard and conditional follow eligibility are unchanged.
2. **Secondary facts:** redundant separate Market Structure Brief (RSI, ATR, bias, object count) and context/selected-object list are grouped into an accessible **Show details / Показать детали** disclosure on screens <=900px. Desktop always shows them. The button exposes `aria-expanded` and `aria-controls`; the concealed region is genuinely `hidden` and cannot capture pointer/tab focus.
3. **Verified conditions:** the existing ABOVE/BELOW boundary actions stay outside the disclosure and remain visible. They show explicit closed-bar conditions, not BUY/SELL, target or probability.
4. **Action hierarchy:** the five existing evidence/analysis/scenario/Watch/Ask VETO actions remain fully functional; on touch screens they form an accessible horizontal rail with >=45px targets rather than a stack of tiny duplicate cards.
5. **Scenario Lab:** real scenarios from `buildScenarioResearch` now present localized **CONDITIONAL SCENARIO / УСЛОВНЫЙ СЦЕНАРИЙ** or **INSUFFICIENT EVIDENCE / ДАННЫХ НЕДОСТАТОЧНО** and large finger-sized condition/evidence/Watch actions. No fake probabilities, forecasts, or remote notifications.
6. **Light/dark:** visual tokens from V46 are reused; no candlestick paint or market source formula changes. Breakpoint <=360px uses stacked summary cells rather than overflowing.

## Release gates

- Added `tests/veto-charts-v47-first-fold.test.mjs` (5 source/semantic checks, isolated inspection passed 5/5).
- Existing native browser test `tests/veto-charts-v11-browser.mjs` extended to assert mobile disclosure collapsed by default, expand -> reveal actual RSI/ATR evidence -> collapse, and desktop visible by default; must pass on 360/390/768/1440/1920.
- Existing Chromium V46 mobile tests also run in production acceptance.
- New V47 source tests required in `build:charts-render` and `qa:charts:production`.
- Not yet accepted until actual Render/Chromium logs confirm. Exact release acceptance still includes native source tests, security/privacy gate, full Chromium suite, Android physical touch test and operator/database signoff.

## Rollback boundary

Keep V47 a separate draft stacked PR. Do not merge to main. A separate preview branch can be copied to the existing free Render review site after archiving the earlier V46 snapshot. Do not touch the paid Vercel production project or Supabase/Neon billing.

## Verified Render preview receipt — 2026-11-06

- **Public visual preview URL**: https://veto-charts-v10-review.onrender.com/
- **Render deploy**: `dep-dbmvbm3ncjis73ak8hfg`, commit
  `d239413c627c16a4efa9622ea517ccded1f2ee06`.
  Result: `LIVE`, completed 2026-11-06 15:45:21 UTC.
  The Render branch commit copies the exact V47 preview tree at
  `preview/veto-charts-v47-share-20261106` commit `f6ece7d`.
- Native `typecheck:charts`: PASS.
- Native source contracts: `test:charts-mobile-v46` 7/7 PASS;
  `test:charts-first-fold-v47` 5/5 PASS.
- Vite built a new static application: 244 modules and asset hashes
  `index-BUN3lYBH.css` / `index-dIhe1wkE.js`.
- Native Playwright Chromium `tests/veto-charts-v11-browser.mjs`: PASS
  at widths 360, 390, 768, 1440, and 1920px.
  That suite now explicitly confirms secondary analysis collapsed on narrow
  screens, expand -> genuine RSI/ATR visible -> collapse, while desktop
  always shows that content. Existing source receipt, chart, Replay,
  evidence, actions, theme behavior remain tested.
- Native `tests/veto-charts-v46-mobile-browser.mjs`: PASS at 390 and
  1440px. Existing LENS, drawer, source data and Ask VETO remain functional.
- Render preview receipt reports `browserProbe=PASS`, but deliberately
  `productionQa=NOT_CERTIFIED`. This is **not** a claim that the entire
  `npm run qa:charts:production` gate, actual physical Android usability,
  server-side alerts, live billing or connected account security is verified.
- Previous visual V46 branch preserved at
  `archive/veto-charts-v46-review-pre-v47-20261106`. No main merge or
  production environment change. Browser verification of public URL succeeded.
