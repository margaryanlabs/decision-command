# VETO Charts V198 — Mobile chart command bar / staged UI

Date: 2026-11-15.
Stack: integration V177 → V196 PR #833 → V197 PR #834 → **V198**.
Exact base for this branch: `feat/veto-charts-v197-overlay-arbitration-20261115` at `84ec92fe9e33bc6b66c1eda5c3c6cb5421dfb8e3`.

## UX problem observed

The Android chart first fold has a source caption, a top chart row with 5 equal icon buttons, a bottom 5-item app dock, an opt-in advanced toolbar and separate Lens/Decision triggers. Three chart toolbar icons duplicate functionality discoverable from the rest of the app; small touch targets make accurate use harder. We must reduce the visible command count without deleting any research action, removing provenance or creating another navigation system.

## Implemented (presentation/navigation only)

- On phones up to 700px: show **Mode / Tools / More** as three 44px command targets. Existing evidence, Time Machine and focus actions move behind the clearly labeled chart **More** disclosure.
- On desktop and tablet widths above 700px: preserve the original five chart toolbar commands and hide the new More button completely.
- The original mode picker remains functional, using its existing research descriptions. The existing advanced tools drawer remains opt-in.
- The original evidence, history and focus handlers are reused. Unsupported `researchOnly` venues still disable Evidence rather than suggesting a new live source.
- The More menu uses a real HTML button, `aria-expanded`, `aria-controls`, `hidden`, accessible action text, keyboard Escape and pointer-outside dismissal. When resized above 700px the menu closes.
- All source labels remain visible in the smaller chart caption; only the decorative `01` counter is removed on mobile.
- The menu is a single native action group, scrollable, placed above the fixed bottom dock and safe area, colored with existing dark/light theme tokens and subdued burgundy focus.
- A controlled `chartMoreOpen` state reuses V197's occupancy policy. Opening the new chart menu closes Lens, inspector and the global More; opening a conflicting sheet closes the chart menu. A second evidence overlay is not introduced.

## Explicit non-changes

- No market polling, source freshness logic, chart canvas/gestures or OHLCV parsing modifications.
- No risk budget, strategy decisions, HELIX Bot, Paper Bot, exchange API, orders, Supabase, payment, auth, account, Render or live-trading changes.
- No automatic merging of parallel branches, force-pushing or production changes.

## Test evidence

- **3/3 Node v22.16.0 local tests passed** for exact V198 mobile action helper, verified by Git blob SHA `12d415494047c383971889b60dd77e6391a3336d`.
- New repository regression suite: `tests/veto-charts-v198-mobile-command-bar.test.mjs`. Not yet executed within the complete repository checkout.
- Full TypeScript typecheck, production build, Playwright/Chromium Android verification and regression suite remain **unverified** because this environment has no remote Git network checkout and GitHub CI/Vercel have been failing to start/build.

## Release acceptance / QA

1. Run `node --experimental-strip-types --test tests/veto-charts-v198-mobile-command-bar.test.mjs`, `npm run typecheck:charts`, the appropriate app test suite and the production build on a complete checkout.
2. At 320, 360, 390, 430, 700 and 701px: exactly 3 mobile actions at <=700px, all 5 direct actions at >=701px. Verify browser zoom 200% and Fold folded/unfolded.
3. Confirm Mode popup, tools drawer, evidence (supported and disabled venue), Time Machine and Focus actions have the same side effects as pre-V198.
4. Open More → Lens, More → Decision HUD, More → inspector, More → Paper, mobile navigation More and command palette. Ensure one sheet, no stale menu, no hidden click layer and no lost chart touches.
5. Verify physical tap targets, outside dismissal, Escape focus restoration, scrolling in both themes and landscape, voiceover labels and source timestamps.
6. Reconcile PR #831 / #832 and any later V196–V198 work against integration HEAD; **do not merge until proven**.
7. No production deploy without green tests, exact release SHA and tested rollback.

## Rollback

Revert only V198's toolbar module, component, workspace wiring and CSS; preserve V196, V197, HELIX, exchange and Chart data changes.
