# VETO Charts V199 — isolated combined candidate (NO DEPLOY)

Date: 2026-11-15. This is an independent **staging integration candidate**, not a production branch or an approval to launch real trading.

## Git ancestry and exact sources

- Parent 1: V198 head `8c8ee9307294911662b771b60c51874da1cc0dfe` (including the V196→V197→V198 stack)
- Parent 2: V194 head `21cf73dcb07f62d9528f72a57fb0a623a74d623a` / draft #831
- Parent 3: V195 head `b2b4de56f66cf6765d4b6db6010bafc41d961a0d` / draft #832
- A single **three-parent review merge** brings source history into the staging branch without merging the original PRs to integration, default, Render, or production.
- Base tree comes from `54655c8199be89657149d870587499e9006556b2`, exact V198 code.

## Manual resolution of intersecting files

- `veto-charts-experience.tsx` keeps all V196/197/198 state coordination and CSS; inserts V194 mobile clarity stylesheet immediately after the existing V167 CSS import. Does not move the 44px V198 command bar or modify source/workspace state.
- `veto-terminal-v18.tsx` keeps the V198 mobile toolbar with its real existing callbacks, and passes V195 verified source receipt status into `VetoLiveMidQuote`.
- `veto-auto-paper-live.tsx`: exact V194 ledger data-label implementation, unchanged paper quote, fills, P&L and timestamps from server.
- `veto-live-mid-quote.tsx` and `veto-charts-v53-mid-guide.css`: exact V195 components/styles, retaining original bounded MID polling and verified bar timestamp.
- V194 and V195 helper/CSS/regression/docs files imported without modification.
- No changes to HELIX Private #830, Exchange Command #829, migration SQL, auth, credentials, payments, live orders, Supabase or Render.

## QA status

- Remote source preflight before committing candidate: 13/13 integration gates passed (import order, V197 overlay state, V198 command bar, V194 six Paper labels and V195 quote/source receipt).
- This is a source-level merge check only: **not TypeScript compilation, not Vite build, not browser QA and not security certification**.
- The individual V194–198 isolated tests and contracts are included in the integration tree. All five suites must run together on the exact final HEAD before release.
- The older GitHub Actions runs returned `startup_failure` (no executed jobs); Vercel isolated build hit a rate limit. These must not be reported as successful builds.

## Next QA gates

1. Run `node --experimental-strip-types --test tests/veto-charts-v194-mobile-review.test.mjs tests/veto-charts-v195-quote-readout.test.mjs tests/veto-charts-v196-decision-readout.test.mjs tests/veto-charts-v197-overlay-arbitration.test.mjs tests/veto-charts-v198-mobile-command-bar.test.mjs tests/veto-charts-v199-integration-contract.test.mjs`.
2. Check `package.json` for correct Charts typecheck/build commands, run typecheck and a real production build.
3. Browser QA: 320px, 360px, 390px, 430px, Galaxy Z Fold folded/unfolded, light/dark, 200% zoom, historical/replay and a disconnected market.
4. Verify mobile chart first fold and all active evidence sheets; never two overlays at once. Verify V194 Paper cards/ledger and V195 source labels after switching venues and data loss.
5. Verify phone permissions and keyboard access; source/UTC labels distinguish MID, verified closed bar, and stale/historical; no order action is implied.
6. Read current integration HEAD, review and reconcile ALL concurrent branches through the centralized release gate; resolve repeated/obsolete PRs explicitly.
7. Do not deploy production, apply DB schema changes or enable real-money execution until every release gate passes.

## Rollback

V199 is a separate test-only branch. Do not merge it to a shared branch before QA. Abandon/revert V199 if browser QA fails. No force push.
