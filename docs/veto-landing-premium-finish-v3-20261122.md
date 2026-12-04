# VETO Landing — Premium Finish V3 (visual quality gate)
Date: 2026-11-22 · Scope: public commercial landing only
Baseline release: `f2691f6c06ee56e5f1cf501cc74319cb8a825e2f`
Source evidence: owner-provided 32.6-second Android screen recording (`1000069634.mp4`) and six previously reviewed mobile screenshots.

## Problem statement

The V2 release improved meaning but some shapes lost visual authority: too many thin strokes compete for attention, the Eye Lite globe has text-only asset identity, some diagram lines appear merely decorative, the Risk controls area is unnecessarily empty, missing Eye Lite headlines leave a visually weak panel, and the plan comparison is overly utilitarian.

**Non-negotiable:** "better than before" means preserving the current V2 semantic improvements while raising visual hierarchy, not restoring older crossed-orbit drawings. Avoid generic gradients, glowing purple, fake 3D, fabricated metrics, or continuously busy motion.

## Hard constraints
- Do not edit authenticated Charts, HELIX runtime, billing, Auth, live execution, Supabase or keys.
- Preserve the existing V2 film, historical BTC archive, candle OHLC/no-lookahead, actual source status and risk engine.
- Exact approved VETO UI palette. BTC / ETH / SOL mark brand hues may appear *only within their original repo SVG assets* (`/assets/marks/{btc,eth,sol}.svg`).
- No external icon packages/CDNs, hardcoded live prices, simulated market relations presented as facts, WebGL, fixed-duration timers or uncontrolled animation loops.
- RU/EN copy, touch targets, keyboard operation, high contrast, narrow mobile/Fold, reduced-motion and hidden-tab/offscreen behavior.
- Work in a separate PR; verify specific changed commit. Do not deploy merely from source-level confidence.

## Work packages
1. **Eye Lite flagship**
   - Use the repo's existing authentic BTC, ETH, SOL marks in asset tabs and the globe's center; retain symbol text accessible to AT.
   - Three visual tiers: expressive primary source-to-context path, secondary spherical latitudes, restrained ambient structure; use static SVG surfaces and gentle slow orbit only while visible.
   - Keep quote/news data unchanged; turn the no-verified-headline state into a composed, truthful source-status surface without invented news.
2. **Line-weight restoration**
   - Establish explicit primary/secondary/ambient stroke tokens; active subject strongest, latent geometry soft.
   - Improve mobile diagram legibility; never let sub-1px lines convey required financial semantics by themselves.
3. **Explanation blocks**
   - Preserve three-stage Decision Memory and 7-stage workflow; slightly enlarge informative shapes on small screens, emphasize selected path, avoid unnecessary orbital noise.
   - Preserve actual BTC 4H candles and support-anchored replay; accent the selected candle and support, never invent OHLC/volume/future candles.
4. **Risk Lab**
   - Fill unused controls whitespace with a compact, real-data stop-distance and round-trip-cost readout. It must recompute with the model inputs.
   - Keep the existing status (within/rejected/incomplete), risk budget and model untouched.
5. **Pricing / small details**
   - Refine plan rows, separators, interactive states, price alignment, mobile spacing and focus styling. Do not change prices, entitlements, checkout links or mark a plan "most popular" without evidence.

## Acceptance
- No edit to `veto-charts-v87-motion-chart.tsx`, `veto-landing-film-v2.css`, HELIX or any server/worker directory.
- Source and render contract tests confirm static assets, semantic states, chart truth and no fake data.
- At least 320, 360, 390, 430, 820, 1024, 1440 responsive review (real Samsung Fold physical check remains separate).
- TypeScript (global and Charts), Vite+Nitro build and full Render isolated QA gate pass on final exact SHA; review mobile screenshots and compare to baseline.
- Release to production only after no-regression visual QA and explicit production authorization, with deployment receipt and rollback target.
