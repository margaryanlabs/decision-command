# VETO Charts V10 — isolated Render review (not production)

Prepared: 2026-11-03. Canonical PR: [#704](https://github.com/margaryanlabs/decision-command/pull/704).
Sister PR #703, `main`, existing VETO/Render services, database and secrets must remain untouched.

## Deployment strategy

Use a **new Render Static Site**, not an existing production web service. It serves the *actual V10 React component*, compiled by the existing `review/charts/vite.config.ts`. It does not serve the full authenticated VETO/TanStack Start/Nitro server. This is intentional: the global `npm run build` prebuild/typecheck gate has pre-existing auth route errors and GitHub Actions jobs currently fail to start.

| Setting | Value |
| --- | --- |
| Service type | Static Site |
| Name (suggested) | `veto-charts-v10-review` |
| GitHub repository | `https://github.com/margaryanlabs/decision-command` (private; Render must be authorized) |
| Branch | `feat/veto-charts-v10-hybrid-20261103` |
| Root directory | repository root (`.`) |
| Build command | `npm ci --no-audit --no-fund && npm run build:charts-render` |
| Publish directory | `dist/charts-review` |
| AutoDeploy | OFF (`no`) to avoid building on every unverified push |
| Environment/secrets | none required for the client-side read-only market observations |
| Workspaces | select only a workspace **explicitly confirmed by the account owner** |

The `build:charts-render` command runs the separate Vite review build (avoiding the huge production prebuild), checks the resulting hashed JS entry, and copies the built index to `veto-charts/index.html` for the product's existing absolute brand link. The review router accepts both `/` and `/veto-charts`. No second implementation, mock quotes or runtime API proxy is created.

The standalone header clearly says *PREVIEW · NO TRADING* and hides the non-functional production sign-in link. Chart data is requested from real Hyperliquid `candleSnapshot` by the browser; if that request fails (including CORS/network restrictions), the chart should show an unavailable state, not fake candle data. The client keeps drawings and Scenario Watches in browser `localStorage`; there is no connected LLM, server-signed audit journal, background alert delivery or trade execution.

The preview's `index.html` has `robots=noindex,nofollow` but that is **not access control**. A public Render URL is publicly reachable. Do not include user secrets or sensitive account information.

## Operational verification after a preview build

1. Inspect the Render build logs; `npm ci` and `npm run build:charts-render` must finish successfully with the configured publish directory present. Do not assert success before the provider does.
2. Open both the Render site root and `/veto-charts/` route. Verify the exact same V10 UI renders and brand navigation does not 404.
3. Confirm BTC, ETH and SOL candle requests. If blocked, verify Hyperliquid browser accessibility and show an error instead of modifying prices.
4. Manually test zoom/pan, selected trendline A/B evidence, Replay with no future candles, local drawing Undo/Redo per market, local Scenario Watch, mobile width 360/390 px and JSON provenance export.
5. Run `npm run typecheck:charts`, `npm run test:auto-charts`, targeted ESLint and full Chromium flows against the current commit in a trustworthy build environment. Render's preview build alone is **not** that QA gate.
6. Keep production VETO unchanged. No PR merge or production deploy without current-head unit/browser checks and auth full-build repair.

## Current status

- GitHub branch and isolated Render-compatible review build configuration have been prepared.
- Render workspace selection is awaiting explicit account-owner confirmation; this document does **not** assert creation of a service, a successful remote build or a public URL.
- GitHub Actions reports `startup_failure` on both PR and `main` workflows before jobs; the cause remains undiagnosed.


## Render provisioning attempt — 2026-11-03

The owner explicitly confirmed **My Workspace (margaryanlabs@gmail.com)**; Render workspace ID is `tea-dbjdk5k9v7es739q3scg`.

Read-only Render inventory showed 10 existing services; no service named `veto-charts-v10-review`. The existing `veto-charts-monolith-preview` was sourced from a **different GitHub repository** and was deliberately not changed.

A new Static Site create request was submitted with exactly the feature branch and build/publish settings above and `autoDeploy=no`. Render rejected it before provisioning with:

> passed in repository URL is invalid or unfetchable: https://github.com/margaryanlabs/decision-command

This is a **repository access / Git connection blocker**, *not* a Vite build failure. Its exact origin (private repo app scope versus other credential restrictions) is unverified.

**Owner action required:** Open [Render GitHub App installation](https://github.com/apps/render/installations/new), select the relevant GitHub account or organization, **configure Repository access** to include `margaryanlabs/decision-command` only, and save the change. Official instructions: https://render.com/docs/git-provider#github-details . Do not broaden access to all repositories unnecessarily.

Once the owner grants access, retry creating a **new** Static Site. Then inspect the real Render deploy/build logs, verify `/` and `/veto-charts/`, and return a verified provider URL. Confirmed after the failed call: `veto-charts-v10-review` was **not** created; 10 existing services remain.

Current PR #704 stays draft and production remains unchanged.
