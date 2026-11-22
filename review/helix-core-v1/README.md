# HELIX CORE SHOWCASE V1 — standalone QA

A self-contained one-file interactive demonstration at `index.html`.

## What it explains

1. **Observe** — market inputs flow into the decision core.
2. **Reason** — primary and alternative hypotheses are compared.
3. **Protect** — a separate risk mandate passes or vetoes.
4. **Act** — an approved example can proceed to Paper; live execution is *never* implied.
5. **Remember** — the evidence and outcome become an auditable record.

A guided 40-second show, manual stage buttons, RU/EN copy, inspectable four core layers, and a **Volatility Shock** example that makes Risk return WAIT / NO TRADE and prevents the next stage from implying action.

## Technical implementation

- Plain HTML + CSS + Canvas2D + SVG, entirely offline and without dependencies.
- Art-directed embedded WebP background; the scene-specific geometry, animated light rings and moving particles run in browser code.
- A causal event rail remains visible even when the user pauses.
- No exchange secrets, payments, accounts, live market quotes, network requests or live orders.
- One landing-block candidate only; all existing VETO landing components remain unchanged.

## Local QA

Chromium browser interaction tests completed on **320, 390, 430, 820 and 1440px**. Checks covered five stage transitions, both branches of risk, X-Ray, 4 layers, RU/EN, horizontal overflow, JS exceptions, autoplay timer, and reduced-motion timer. This does not certify aesthetic acceptance on physical Samsung Fold 5 or production UX.

## Release gate

1. Open standalone Render QA page on folded/unfolded Galaxy Z Fold 5.
2. Verify readable titles, action buttons, reduced-motion, pauses, stage colors, shock/veto logic, and performance.
3. Obtain owner visual acceptance; integrate the section after the existing landing chart in a *separate*, conflict-checked PR.
4. Do not merge or deploy to production by virtue of automated tests alone.

**Related prior experiment**: Draft PR #883, which must not be accidentally merged with this standalone version.
