# HELIX Intelligence Nexus v2 — Release & Visual QA

**Branch:** `feat/helix-nexus-cinematic-rebuild-20261122`  
**PR:** #883 (Draft until complete real-browser visual QA)  
**Target service:** Render LABS / `veto-charts-live`  
**Placement:** One new section after the interactive landing chart, before the existing Decision section  
**Scope:** This section and its own source files only. No edits to the other sections, chart engine, Supabase, billing, exchange execution, or HELIX worker.

## Why v2 exists

The v1 production rollout passed source-level tests but was visually underpowered in the owner's Android screen recording. Its geometry was primarily fine lines, source systems were not recognizable, the mobile layout had a large empty center, and chapter switching did not sufficiently communicate the processing pipeline. Successful deployment is **not** a design acceptance criterion.

## Implementation

- `veto-helix-nexus-premium-3d.tsx`: original native WebGL2 geometry with physically distinct tubular intertwined strands, bridge rungs, orbital rings, risk segments, memory nodes, depth testing, two directional highlights, and GPU particles. No fictitious prices.
- `veto-helix-vector-fallback.tsx`: independent, scene-specific rich SVG for browsers with no WebGL2 or a lost context. Chrome/burgundy gradients, orbital lines, material sheen, risk/memory detail. It must never be blank.
- `veto-helix-intelligence-nexus.tsx`: five RU/EN chapters, active-stage controls, scene telemetry and real repository logos for Binance/Bybit/OKX/Hyperliquid; logos do **not** imply that any user's account is connected.
- `veto-helix-nexus-premium.css`: isolated material / layout / motion layer and responsive reconstruction, not global CSS overrides.
- An explicit `PROCESS ILLUSTRATION · NOT A TRADING SIGNAL` label is always visible.

### Scene semantics

| Stage | User learns | Visual emphasis |
|---|---|---|
| Observe | Market-source context, freshness and structure | Source paths, cold data stream and globe |
| Reason | Competing thesis, regime and invalidation | Opening/tension of double-strand core |
| Protect | Limits, position risk, correlation and WAIT/reject | Segmented protective orbit, amber |
| Act | Paper versus independently authorized execution | Reversed downstream path, restrained green |
| Remember | Thesis/evidence/outcome archived for replay | Distributed memory nodes, cool data links |

All values in the visual stage are *illustrative labels*, not current exchange metrics, proof of live bot activity, forecast accuracy, realized performance, or current account authorization.

## Motion/performance requirements

- WebGL initializes only in this section and stops on browser tab invisibility / intersection exit.
- Pausing animation must stop `requestAnimationFrame`, not merely freeze the rotation time while rendering continuously.
- `prefers-reduced-motion`: no automatic motion, preserve the static composition and manual stage selection.
- Mobile uses lower DPR limit and 28 FPS cap, desktop 45 FPS cap.
- On context loss, reveal the vector fallback.
- Avoid adding Three.js/GSAP dependencies to the main site's initial bundles solely for this section.
- Prefer smaller real browser measured GPU cost and long-task freedom over a fixed particle count.

## Acceptance matrix — not yet signed off

1. **Render QA:** `npm run qa:charts-v134-candidate`, TypeScript, Vite/Nitro build, landing regressions, strict dependency audit, and SSR smoke all pass on this commit. No unrelated regression.
2. **Desktop** 1440 and 1024: Core visible and dimensional, individual strands discernible, source logos correctly loaded, no overlapping controls or obstructed content.
3. **Mobile** 320/360/375/390/430/600/700/820 plus physical Samsung Galaxy Z Fold 5 folded/unfolded: No horizontal overflow, clipped labels, unreadable source names, or gesture conflicts.
4. **WebGL2 permitted:** shader compile/link success, geometry visibly animates, all five chapters produce perceptible changes, Pause halts render, hover camera displacement remains subtle.
5. **WebGL denied/context lost:** SVG fallback remains attractive and shows all stage meaning without network or GPU.
6. **Touch and keyboard:** All five stage buttons reachable, `aria-pressed` follows selection, pause is announced correctly, scroll remains natural.
7. **Reduced motion/low-power:** Static fallback and controls usable; no continuous offscreen rendering; no browser console errors.
8. **Proof boundary:** Any visual claims of connection, account health, PnL, guaranteed gains or live trading must be grounded in actual verified product data; otherwise do not show them.
9. **Release:** Compare against current Render LABS production HEAD and all other active PRs immediately before merge. Deployment only on the certified commit. After deployment verify the exact SHA and section in public EN/RU and roll back if visually broken.

## Verification already available

- Source shape and invariants were inspected on the Draft branch.
- The independent vector geometry was rendered in local headless Chromium as a *composition study* at desktop and small-screen widths. This does **not** verify the React SSR build or GPU shader compilation.
- Local Chromium does not expose WebGL2 in the current execution sandbox.
- Repository GitHub Actions for this project have previously returned `startup_failure`; do not interpret missing checks as success.
- This PR is **not** visually certified or deployed. Previous production v1 remains active.

## 22 November 2026 — GPU QA findings and repairs

The actual native WebGL2 vertex/fragment shaders were extracted from the Draft renderer and compiled in a *locally created Mesa OpenGL ES 3.2* software context. **Both mesh shaders compiled and linked. Both particle shaders compiled and linked.** Each of the rendered Observe, Protect, Act and Remember technical frames returned `GL_NO_ERROR`.

This rendering pass discovered **real visual defects invisible to source tests**:

- The old camera scale (`uFrame` = 1.11 desktop / 1.18 mobile) cropped the main sculpture.
- 39 thick ladder rungs and large metallic beads hid the double-strand silhouette.
- Drawing the globe/links in a foreground additive pass crossed the sculpture with noisy cyan lines.
- Adjacent tube segments reused flat normals, producing stripe/ribbing artifacts on metallic material.

Implemented and GPU-reviewed remedies:

- Camera framing reduced to 0.73 desktop and 0.88 mobile. No automatic reliance on a clipped viewport.
- Endpoint-consistent smooth tube normals; 16 thinner support rungs and six small bead pairs.
- Globe/source context drawn behind the physical strands; more restrained opacity and stage-specific lighting.
- Distinct amber risk gate, green *illustrative/authorized* action path and cold-blue memory highlights. No fake market values or live-order status.
- V2 source badges are now actual keyboard/touch buttons; choosing a named venue highlights its background path and filters the animated particles corresponding to that example source.
- Continuous, depth-sorted SVG double-strand fallback replaces artifact-heavy per-segment shadow strokes.
- 44px mobile source targets, pause-aware CSS and GPU frames, 320px and 390px local composition studies.

**Technical limits of this verification:** Mesa GLES 3.2 is a valuable shader/geometry test, not an end-to-end Chromium WebGL2 or physical Samsung Fold 5 test. The desktop GPU studies show only the renderer, without the site's real React layout/CSS. The static browser layouts are illustrative mirrors, not screenshots of the assembled Vite/Nitro build. The 20 source-based regression tests executed successfully against the Draft branch, but no authoritative `npm ci`, TypeScript compile, production Vite build or hosted browser QA has yet been completed on that branch.

This PR **must remain Draft**, and the active Render LABS service must remain on its previous verified commit, until full build, desktop/mobile real-browser interaction, foldable viewport and reduced-motion acceptance are confirmed.


## Next interaction pass — Interactive Decision Core

Additional user-approved interactive behavior has now been implemented in this same Draft PR:

- **Tap the core:** a keyboard-operable hotspot and a second header switch open/close an X-ray reveal.
- **Four anatomical layers:** Signal, Reasoning, Risk and Decision Memory have their own WebGL surface groups with selected-layer shading; the non-WebGL SVG alternative exposes equivalent distinct rings.
- **Animated reveal:** shell opacity and core expansion smoothly interpolate; reduced-motion and paused scenes use an immediate static state instead of background GPU work.
- **Physical stage transitions:** Observe / Reason / Protect / Act / Remember blend geometry and layer intensities over ~780 ms rather than changing text with a static object.
- **Opt-in Scroll Story:** the user may enable ordinary passive-scroll progress mapping; the code never calls preventDefault or traps wheel/touch scrolling. Clicking a stage restores manual priority.
- **Source exploration:** the four existing official venue badges are touch/keyboard controls that visibly focus diagram routes and the corresponding renderer particles, with an explicit *illustrative, not connected* label.
- **Mobile:** 44px minimum source targets; source feedback is rendered in a separate ribbon below the theatre so it cannot collide with stage pills; narrow Fold header retains a separately announced X-ray button.
- **No privileged actions:** no added API calls, keys, payments, subscriptions, order execution, exchange connections or synthetic market quotes. All interactions remain product storytelling.

### Verification status for this pass

- **26/26 source-regression contracts passed** using the branch’s actual test file against its latest GitHub files. These were executed as source-level assertions and do not imply that the React/Vite bundle compiled.
- A local Mesa OpenGL ES 3.2 technical harness compiled and linked the X-ray mesh and particle programs; the first Risk-anatomy GPU frame returned \`GL_NO_ERROR\`. This is a renderer-level technical test, not a screenshot from the website or a certified browser interaction.
- Rendering/asset work remains scoped to seven files within the HELIX Nexus component, its own CSS, visual QA documentation and existing landing regression tests. Existing landing sections stay unchanged.
- **Still required before release:** actual TypeScript/Vite/Nitro build on the branch, interactive browser captures at desktop/320–430px/Fold, WebGL context-loss test, keyboard navigation, long-task/GPU performance, EN/RU verification, and owner visual acceptance. GitHub Actions for recent commits show \`startup_failure\`, and Render LABS has PR previews disabled. Do not mislabel static tests or Mesa frames as a browser signoff.
- **Production remains the previous deployed SHA** until those gates pass; do not merge Draft PR #883 only to cause an automatic release.



## Isolated Render LABS React/TypeScript/browser QA — Nov 22, 2026

The real HELIX component was built and published **without modifying the production VETO site**:

- **QA service:** \`veto-helix-nexus-pr883-qa\`
- **QA URL:** https://veto-helix-nexus-pr883-qa.onrender.com/
- **QA build branch:** \`feat/helix-nexus-cinematic-rebuild-20261122\`
- **Browser smoke tool:** https://veto-helix-nexus-pr883-qa.onrender.com/?selftest=1
- **Current QA build gate:** \`npm ci\` → \`vite build --config review/helix/vite.config.ts\` → \`npm run typecheck:charts\` → \`prepare-helix-nexus-qa.mjs\`
- **Result:** isolated Vite bundle and strict Charts TypeScript passed on Render after resolving six nullability errors in GPU shader-program closures.

The first source-only contract suite had 26/26 passing checks. A JavaScript-capable browser then executed an opt-in UI smoke self-test: **21/21 DOM state/interaction checks passed** for stages, X-ray, all four inner layers, source focus/deselect, Scroll Story start/stop, Pause/Play, and no horizontal overflow *in the extractor's document*. This confirms the React event handlers work; it does not certify visual quality, actual mobile touch, or the production site.

**Important QA-tool limitation:** The content-extraction browser appears to omit external CSS and deny WebGL2. Its reported section height (~4800px) is an unstyled DOM measurement, **not evidence of a 4800px production layout**. The canvas reports its default 300×150 backing size; the fallback SVG is shown. Subsequent QA-only inline-CSS probes were added to distinguish extractor limitations from application layout and should not be interpreted as a visual sign-off unless computed styles confirm the layout engine applied them.

Still open: screenshot verification with CSS and WebGL2 enabled, real physical Samsung Fold 5 check, reduced-motion and touch QA on the hosted assembled page, full VETO Nitro/SSR release build, and owner approval of the final premium visual. Keep PR #883 **Draft** and leave VETO production at the last verified SHA.

## Recommended gate

Do not repeat v1's early deployment. Obtain real screenshots or browser/video evidence of the assembled branch at the widths above and inspect the center sculpture and UX, *then* release through the production QA pipeline.