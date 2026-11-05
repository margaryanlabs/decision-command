# VETO ONE / VETO Charts — V28 Release Checkpoint

**Established:** 2026-11-05 (Asia/Tbilisi)  
**Source repo:** `margaryanlabs/decision-command` (private)  
**Draft PR:** [#718](https://github.com/margaryanlabs/decision-command/pull/718)  
**V28 application code head before this checkpoint:** `488170ab7fd6171aaebc07f025bac9bf23f2ba21`  
**Branch:** `feature/veto-one-precision-ui-v25-20261105`  
**Status:** IMPLEMENTED IN SOURCE; **NOT DEPLOYED OR ACCEPTED AS PRODUCTION READY**

## 1. Links and what they prove

| Resource | URL | Verified meaning |
| --- | --- | --- |
| Latest source and review | https://github.com/margaryanlabs/decision-command/pull/718 | Actual draft changes; *not* a live app |
| Exact V28 application snapshot | https://github.com/margaryanlabs/decision-command/tree/488170ab7fd6171aaebc07f025bac9bf23f2ba21/review/charts | Pin to the V28 review entrypoint/source; requires repo access |
| Existing V23 interactive review | https://veto-charts-v10-review.onrender.com/veto-charts/index.html?v=veto-one-v23-5ad0a0f5 | Earlier V23 build only, **not** V28 |

**No public interactive V28 URL has been verified or delivered. Never advertise the V23 Render URL as V28.** No screenshot-only imitation may stand in for the actual React chart.

## 2. Delivered to GitHub (code present, not runtime-certified)

- **Actual app entry:** isolated Vite static review imports the production `VetoChartsExperience` React component; not a parallel marketing mockup.
- **Market chart:** OHLCV integration via Hyperliquid `candleSnapshot`, chart-native technical layers, drawing tools, chart navigation, observed bars and empty future-space handling in source.
- **Research interaction:** Candle X-Ray and chart-focused evidence drilldown, conditional scenarios, evidence Inspector/LENS, Time Machine replay and historical research handoff are implemented in source.
- **V24:** observed two-candle A/B comparison and source-only measured ratios; no prediction or trading order.
- **V25:** True Black / White design tokens, typographic hierarchy and numerals, mobile sizing and full-width chart/Inspector interactions, keyboard closed-candle navigation.
- **V26:** allowlisted bilingual Quick Command, Ctrl/⌘+K and mobile More navigation, keyboard/accessible controls.
- **V27:** source receipt with provider, last closed bar UTC, local fetch receipt, stale/error/replay distinction and visual warning.
- **V28:** compact mobile source receipt to keep timeframes visible, expanded provenance panel bounded to mobile width; browser regression assertions added.

Presence in source does not prove a specific mobile device interaction or correct production behavior. Market price freshness is *not* an exchange-certified signed quote.

## 3. What is **not** verified / not ready

| Gate | Current verdict | Required proof |
| --- | --- | --- |
| Exact V28 public interactive preview | **BLOCKED** | New isolated deployment at exact source commit; no existing sites replaced |
| TypeScript / complete build | **NOT RUN in this checkpoint** | `npm ci`, `npm run typecheck:charts`, `npm run build:charts-review` pass |
| Existing auto-chart + security tests | **NOT RUN in this checkpoint** | `npm run test:auto-charts` and `npm run test:charts-security` pass |
| Real browser UX | **NOT RUN in this checkpoint** | Playwright: 360/390/768/1440/1920; screenshots and console inspection |
| Physical Android WebView / Telegram | **NOT RUN** | Screen recording + tap/gesture/IME acceptance |
| WCAG / keyboard / light/dark | **PARTIAL CODE ONLY** | Focus order, trap, contrast, reduced-motion and screen-reader QA |
| Data correctness / replay integrity | **NOT RELEASE-VERIFIED** | Closed-bar source, stale/error recovery, no future leakage, A/B bounds |
| Auth / billing / Supabase integration | **NOT IN THIS PREVIEW** | Separate guarded product scope; do not couple to visual QA |
| Market/product validation | **NOT DEMONSTRATED** | Real user task success, retention, latency, differentiated value |
| Production release | **NOT APPROVED** | All P0 gates pass and explicit approval to merge/deploy |

## 4. Infrastructure blockers recorded on 2026-11-05

1. Render workspace `My Workspace`: new isolated static-site creation rejected with **HTTP 400: Hobby Tier is limited to 25 services**. The existing Render V23 site remains unchanged.
2. Vercel account/project `veto-decision-command`: earlier attempted V25 *preview* returned **HTTP 402 `resource_creation_blocked`**, account suspended until a valid payment method. No new preview there.
3. GitHub Actions on draft head returns `startup_failure`: this is not a passed or failed app test and cannot be presented as QA evidence.
4. Repository is **private**, with GitHub Pages not currently enabled. A raw GitHub source link is not an interactive preview.

**No existing service has been deleted or repointed, no production alias changed, and no billable service or provider connection was newly created.**

## 5. Execution plan — gated by evidence, not version numbers

### P0 — Unblock an isolated real V28 preview
- With explicit owner authorization, **reuse a disposable legacy preview** (only after preserving its URL/content), free a Render slot, or fix Vercel billing / connect another suitable host.
- Pin an immutable source SHA into the preview build; `autoDeploy=no`; publish `dist/charts-review`; ensure a valid HTTPS URL and actually load it.
- Reuse the existing isolated build contract: `npm ci --no-audit --no-fund && npm run build:charts-render`. Inspect logs and fail closed if a gate errors.
- Do not touch the main VETO production service, Supabase, existing V23 review, saved market evidence or user drawings.

### P1 — QA first, not more surface modules
- Fix all TypeScript/build/unit/security blockers uncovered in the exact branch.
- Run chart Playwright browser checks at **360, 390, 768, 1440, 1920 px** against an exact built artifact.
- Inspect black/white layouts: no overflow; full graph visible; quote/provenance unobstructed; drawer and dock do not block controls; keyboard/virtual keyboard functional.
- Exercise BTC/ETH/SOL × available intervals, provider 503/retry, stale state, Time Machine, actual candle selection, X-Ray, A/B, drawing undo/redo, Inspector and source popover.
- Compare real before/after browser screenshots and record remaining visual problems by severity.

### P2 — One coherent product interaction
- Normalize open/close/deep-link/focus behavior across chart, Inspector, LENS, replay and evidence panel.
- Chart tools should always expose why a line exists, point-in-time inputs, invalidation and what is *not* established. No unsupported confidence score, pseudo-live quote or forward-looking trade signal.
- Validate touch pinch/pan and chart performance on Android mid-range devices. Prevent click-through, stale selection and hidden actions.
- Resolve copy, loading, empty and error states with real source evidence, not ornamental text.

### P3 — Product discipline before launch
- A release checklist/CI check that fails on source fabrication, future data leakage, broken schema, source mismatch and major accessibility regression.
- Observability, error monitoring, provenance logging and performance budget; separate preview keys/data from eventual authenticated production.
- User testing with repeatable tasks, not subjective “looks premium” alone; choose what to cut, simplify or develop based on results.

## 6. Acceptance criteria

A build is **review-ready** only when the exact public URL visibly runs the actual React/SVG terminal, its current commit is confirmed, no uncaught runtime errors occur across target viewports, source attribution is clear, key interactions function and independent screenshots are reviewed.

A release is **production-ready** only after P0–P2 plus data-integrity/security gates pass, real-device QA is recorded and the owner explicitly authorizes production promotion.

**Next autonomous engineering task:** diagnose/build the exact V28 branch in an isolated environment if available; otherwise pick one source-backed P1 code defect, fix it with a test in draft PR #718, and clearly record the blocker. Never invent a successful deployment or change billing/production to get a link.
