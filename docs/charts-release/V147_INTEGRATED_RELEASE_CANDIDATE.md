# VETO Charts v147 — integrated release candidate

**Assembled in source control, NOT deployed and NOT approved for production.**
Branch: `release-candidate/veto-charts-integrated-v147-20261112`.

## Integrated modules / Объединённые модули

- Charts base: `release/veto-charts-v140-academy-labs-20261112`.
- Academy v146: `feat/charts-academy-bond-execution-practice-v146-20261112`.
- Obsidian Glass v141: `feat/veto-charts-obsidian-glass-20261112`.
- Community RU/EN: `feat/veto-charts-community-ru-en-20261112`.
- Commerce, Membership, Founding: `feat/veto-charts-commerce-foundation-20261112`. Seven overlapping files reviewed. Pricing/Community/Academy navigation and the v141 stylesheet import were retained rather than overwritten.
- Eye Lite: current globe/context code inherited via Academy v146 and the Community branch. The older diverged Eye Lite branch was NOT blindly merged.
- Paper decision chain: v140 JSX and CSS match the paper branch, with newer indexed-access parser syntax preserved in the candidate.

## Isolated static Charts routes / Статические маршруты

`/`, `/veto-charts`, `/eye-lite`, `/community`, `/pricing`, `/academy`,
`/academy/book`, the Academy subpaths, `/account`, `/register`, `/login`,
and legal/support routes. The static Vite entrypoint and Render publish-copy script both
include Eye Lite and Pricing. RU/EN handling belongs to the respective components.

## Safety / Безопасность

- This is **not** the separate institutional VETO Intelligence app. No Intelligence auth or database migration was run.
- The Charts-only Obsidian stylesheet is activated by `data-veto-charts-glass=true`; its blur is disabled at mobile sizes and for reduced-transparency preferences. Candle/plot/risk palettes remain unchanged.
- **Charts payments remain off:** `CHARTS_COMMERCE.paymentsLive=false`; even a configured merchant requires a second explicit server switch. The existing institutional checkout is blocked for Charts product builds.
- Provisional prices and Founding seats are **not** live inventory, promises of financial returns or activated payment offers.
- SQL proposals/migrations are present as code only; do not assume they have been applied to Charts Supabase.
- No email campaign, registration policy relaxation, billing activation, DNS change or Render deployment is implied by this branch.

## Backend boundary / Что нельзя обещать на статическом Render

- The static Charts Vite bundle can display the Eye Lite globe and layout, but its contextual news/social/sentiment hook fetches `/api/eye-lite-context`. A static site has no endpoint at that path by default. The current code truthfully shows an unavailable-source state rather than invented observations. **Live context requires a verified separate API route/proxy or an SSR deployment; neither is provisioned by this candidate.**
- Community includes a Charts-only Supabase RLS migration in source control. A file present in Git is not a database migration applied to the live Charts Supabase. Test real owner writes, read policies and guest behavior before describing Community as fully persistent.
- The visual pricing/Founding page deliberately has `paymentsLive=false`, and any payment route cannot be promoted without a separate server/rehearsal checklist.
- The static review exposes the public pages and member shell but does not prove server-only endpoints or authenticated owner isolation.

## QA state / Состояние проверки

- PASS: branch ancestry includes the four principal independent feature lines.
- PASS: 16/16 source-level integration assertions during conflict reconciliation, including routes, RU/EN links, Obsidian CSS, Academy presence and payment test wiring.
- PASS: comparison shows all 37 Commerce source changes represented; 34 required candidate file changes, while 3 overlapped files already contained the required changes.
- **BLOCKED:** GitHub Actions reports `startup_failure` before creating runnable CI jobs. This is not a test result.
- **BLOCKED:** Vercel's existing build-rate limit.
- **NOT RUN:** full Node/Vite/TypeScript/test suite, mobile/desktop visual regression, browser navigation, SSR auth/payment safety with real owner accounts, performance and contrast spot-check on devices.
- **NOT DEPLOYED:** Render and domain `vetointelligence.com` remain unchanged.

## Required release gates / Выпускать только после

1. `npm ci --no-audit --no-fund`.
2. `node --test tests/veto-charts-v147-integration.test.mjs tests/veto-charts-obsidian-glass.test.mjs tests/veto-charts-community-preview.test.mjs tests/veto-eye-lite-charts.test.mjs tests/veto-charts-v140-paper-chain.test.mjs`.
3. `npm run test:charts-commerce` and `npm run test:academy`.
4. `node scripts/generate-route-tree.mjs && npm run typecheck:charts && npm run typecheck`.
5. `npm run build:charts-review`; inspect the generated HTML, copied deep links, CSS and assets.
6. In browser: desktop and Galaxy Z Fold-size viewport, RU/EN, auth/session, guest routes, Community, Pricing, Founding, Paper demo, Academy and Eye Lite GPU globe; test touch/scroll/focus/performance.
7. Verify paper forward-only data, signed provenance, correct LIVE/STALE messages and no unintended real-order paths.
8. For any SSR promotion: two real account isolation tests, separate Charts Supabase, billing disabled, RLS/permissions, verified legal/contact/redirect flows. This phase is NOT equivalent to the static review build.
9. After QA, have the central Charts release manager choose the correct **existing Labs Render service** and deploy an immutable tested SHA; preserve rollback. Never update the institutional app or create a second service without a separate decision.

The dedicated CI recipe is `.github/workflows/charts-v147-integrated-candidate-qa.yml`.
