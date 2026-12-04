# VETO Charts — Obsidian Glass / Visual Language v1

Status: implementation branch (NOT deployed). Base: `release/veto-charts-v140-academy-labs-20261112`.

## Intent / Назначение

A premium, restrained glass layer for navigational chrome, research cards and secondary panels. Keep all chart marks and financial states visually honest and extremely legible.

Премиальный, но сдержанный эффект стекла для навигации, аналитических карточек и вторичных панелей. Цены, риск, исходы сделок и достоверность данных не превращаются в декоративный элемент.

## Canonical tokens / Токены

| Purpose | CSS variable | Value |
|---|---|---|
| Canvas | `--vog-obsidian` | `#0b0e13` |
| Elevated | `--vog-graphite` | `#171b23` |
| Brand wine | `--vog-wine` | `#75283f` |
| Brand light | `--vog-wine-bright` | `#a54761` |
| Accessible accent | `--vog-rose` | `#d1a0b1` |
| Readable text | `--vog-ink` | `#e8eaf0` |
| Secondary text | `--vog-muted` | `#adb6c4` |

## Coverage / Разделы

- Terminal: header, right inspector, Decision Surface, Paper Dock and optional Paper evidence ledger.
- Landing: product navigation, benefit cards, research/process cards and calls to action.
- Account: authentication card, dashboard statistics, plan and shortcut surfaces.
- Eye Lite: navigation and context only; globe GPU canvas remains untouched.
- Academy: curriculum cards and labs navigation; reading surfaces remain opaque.
- Community: `.vcom-*` selectors provided for integration once that independent feature branch is merged.
- Membership / Commerce (pending merge): `.vc-money` pricing cards, plan highlighting, table, FAQ, member CTAs, Founding Access and founder welcome surfaces.
- Academy v146 (pending merge): exercise cards, interactive practice desk and optional lab checkpoints. Existing answer/feedback semantics remain in the Academy-owned styles.
- Member + Community calls to action: a common oxblood gradient replaces residual coral branding, without overriding disabled state.

## Safety constraints / Границы

- SSR app: stylesheet included only when `VITE_VETO_CHARTS_PRODUCT_SITE=true` and `<html data-veto-charts-glass="true">`.
- Static Render Charts review: imported from `review/charts/main.tsx`, and `review/charts/index.html` supplies the same root marker.
- All glass rules are prefixed by `html[data-veto-charts-glass="true"]`, so shared source components outside Charts in VETO Intelligence are unchanged.
- This stylesheet must not change real market palettes: `--v19-plot`, `--v19-grid`, `--v19-bull`, `--v19-bear`, candles, P&L, SL, risk, LIVE/STALE flags.
- Keep all chart canvases/SVGs unblurred, without a translucent backdrop.
- Backdrop blur on selected desktop panels only (800px+); disabled on smaller viewports. Pricing cards, tables, market charts, Academy answer controls and long-form reading remain opaque; the pricing nav is the only new blur target.
- Preserve all RU/EN copy and accessibility focus treatment; no new labels/data introduced by the visual layer.
- Light theme stays under its existing high-contrast design contract.
- No auth, payment, database, API, Trading/Intelligence backend or Render configuration changes.
- Before promotion: run `node --test tests/veto-charts-obsidian-glass.test.mjs`, `npm run typecheck:charts`, full Charts build and browser QA on desktop/mobile, check contrast with existing low-vision and motion settings.

## Rollout

Merge through the centrally managed Charts release only, after reconciling the latest Academy, Eye Lite, Community and Commerce branches. The new CSS rule layer is isolated and must be tested against their final integrated state. Do not change the production domain or Render branch as part of this feature PR.

**Integration watch (Nov 12):** the Community branch also edits `review/charts/main.tsx`. Preserve both the Community route registration and `import "@/components/charts/veto-charts-obsidian-glass.css";` when resolving this conflict. Eye Lite and Commerce modify sibling Charts components and must be reviewed visually after integration. The visual branch does not cherry-pick their functionality.

## Verification state / Статус проверки

- PASS: inspected source and compared the v141 branch with its v140 base.
- PASS: static assertions for SSR opt-in, static review activation, selector isolation, responsive ordering, palette protection, low-blur fallback and accessible contrast.
- BLOCKED: GitHub Actions reports `startup_failure` with zero jobs created on this repository; its build/test verdict is unknown. Vercel check is separately blocked by the build-rate limit.
- NOT RUN: real browser screenshots, Lighthouse/CLS, full Vite build, TypeScript and route-level RU/EN/desktop/mobile regression.

Do not call v141 production-ready until the dedicated workflow `.github/workflows/charts-v141-obsidian-glass-qa.yml` executes and visual acceptance is signed off.

## Integration matrix / Матрица объединения

| Area | Feature branch under parallel development | Obsidian Glass selector | Preserve on merge |
|---|---|---|---|
| Core Charts / Paper | v140 release base | `.v10-workspace`, `.v125-*`, `.v129-*`, `.v140-*` | Chart rendering, provenance and Risk Budget |
| Community | `feat/veto-charts-community-ru-en-20261112` | `.vcom-root` | `review/charts/main.tsx` route + lang selector |
| Membership / Founding | `feat/veto-charts-commerce-foundation-20261112` | `.vc-money`, `.vc-founder`, `.vc-access-*` | Pricing, entitlement, payment-disabled flags, welcome copy |
| Academy v146 | `feat/charts-academy-bond-execution-practice-v146-20261112` | `.academy-learning-desk`, `.academy-practice`, `.veto-academy-checkpoint` | Scoring, selected answers and exercise accessibility |
| Eye Lite | `feat/veto-eye-lite-charts-20261112` | `.vel-shell` | Globe rendering, source evidence, event data |

**Pricing / sale integrity:** premium visual emphasis must never convert a disabled or unavailable plan into a claim that checkout is enabled. Do not add artificial countdowns, P&L or verified badges.

**Rendering performance:** chart SVG/canvas is never blurred. On touch-sized screens the blur layer is disabled. Check contrast, Chart readability, CSS specificity, Academy scoring highlights, Founding intro and Community interaction after all branch merges.
