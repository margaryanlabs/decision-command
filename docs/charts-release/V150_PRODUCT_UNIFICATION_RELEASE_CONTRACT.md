# VETO Charts — V150 Product Unification & Release Contract
Date: 2026-11-12
Status: WORK IN PROGRESS / NOT APPROVED FOR PRODUCTION

## 0. Product definition

VETO Charts is the consumer trading research product. Its differentiator is an inspectable chain:
OBSERVE → EXPLAIN → CHALLENGE → DECIDE / WAIT → PAPER → MEASURE → LEARN.
It is neither an automated money-making promise nor the institutional Decision Command.
VETO Eye Lite is a research surface inside the Charts ecosystem; the globe is a secondary geographic explorer, not a substitute for market evidence.
A feature deserves space on the main screen only if it serves one of these actions.

## 1. Branch and production truth (do not rewrite history)

- Public controlled Charts SSR: existing Render Labs service veto-charts-live, V135 storefront correction confirmed in PR #765. Existing-user-only registration, private user QA outstanding. Public viewing does not mean full commercial production signoff.
- Source of latest consumer SSR improvements: release/veto-charts-v134-production-candidate-20261111 (contains V135, Eye V6 and merged Academy V148).
- PR #791: draft V147 integration on older release/veto-charts-v140-academy-labs-20261112. Branch comparison on 2026-11-12 showed 23 source commits on v134 missing from V147. NEVER deploy or merge V147 as a blind replacement.
- PR #793: draft Commerce integration toward v134; paymentsLive=false; onboarding and pricing not yet certified in actual SSR.
- PR #780: draft Community trust/safety stacked on PR #773; some consumer Charts Supabase migrations are already applied per PR, and MUST NOT be reapplied.
- PR #784: separate Obsidian visual language branch; global palette replacement is specifically forbidden.
- This branch feat/charts-v150-product-hardening-20261112 is an isolated enhancement branch based on the newer Charts source. It does NOT consolidate Community, Commerce and Obsidian branches by itself.
- Keep immutable source SHAs and compare per-file differences before integration. Do not replace current production service or DNS while testing.

## 2. Site architecture and intended information hierarchy

Global navigation: Charts (primary) | Eye / Market Intelligence | Paper / Journal (authenticated) | Academy | Community | Pricing | Account.
No duplicate or misleading institutional VETO Intelligence home, payment flow or memory hydrator on consumer routes.
First screen on Charts: active market selector, live freshness/source badge, readable price chart, Decision Surface with market regime / hypothesis / invalidation / evidence / WAIT reason and one clear Paper action.
No wide panels overlapping chart candles, excessive CTA duplicates, repetitive tags, oversaturated borders or visual redesign of candle semantics.
Mobile: chart first, compact Decision Card, bottom-sheet for details, Paper action reachable with thumb, no blurred canvas.

## 3. Component-by-component audit and release treatment

| Area | Keep | Problems / release gaps | Action / acceptance |
| --- | --- | --- | --- |
| Charts terminal, price chart, AutoCharts | Existing candle geometry, symbol/timeframe, multi-theme, structure labels | Dense overlays, touch pan/zoom and display coherence | Preserve trading controls, inspect on 320/390/768/829/1440, chart never covered by popups, real market data status visible |
| Decision Card | Main vs alternative hypothesis, reasons, invalidation, WAIT | A generic verdict without evidence/uncertainty can mislead | Each recommendation displays source, timestamp, data quality, invalidation and reason for WAIT / NO TRADE |
| Challenge Engine | Higher timeframe, spread/liquidity, volatility, candle-close, risk gates | Risk of treating checks as magic profit predictor | Explicit pass/fail/unavailable per check, reject incomplete/stale data; never force a trade |
| Risk Budget | Capital, percent risk, entry, stop, fees, slippage | Price/size mismatch and hidden leverage exposure | Precise, unit-tested cost/position-size calculations, cannot bypass invalid stop; consistent mobile display |
| Paper Bot | Forward-only trades, strategy engine, owner ledger, Paper Dock | Genuine two-owner, execution timing and fills not fully certified | Timestamped server-recorded owner events; no backdated trades, fake wins or guaranteed results; fees/slippage and failed fills visible |
| Strategy Proof | Sample size, forward vs backtest, OOS, drawdown, regimes | Risk of ranking unproven strategies as profitable | Show evidence maturity, full tested periods and caveats; never call a strategy proven solely from 3 demo fills |
| Eye Lite / Market Brief | Context feeds, Hyperliquid volume/OI/funding/volatility, source links | V6 relevance was keyword-driven; old/forged sources; too much globe and pink | Source URL verification, editorial reason labels, crypto security priority, neutral panels; next add market-impact comparison with noncausal labels |
| Market universe | Dynamic symbols and top asset selector from source branch | Branches disagree on 3 hardcoded vs data-driven assets | Use only currently supported provider symbols, cap default visible count but provide search, empty and delayed status; no fabricated depth or metrics |
| Eye geography | Sourced policy pins, official event locations, NASA/USGS | Natural disasters not automatically relevant to crypto; globe covers content | Geography optional tab with finance/world layers; source-to-asset pathway, no false map of capital flows |
| News / social | Original links, timestamp, RU/EN, Bluesky | Source label not equal verified origin; X not connected; hashtags not evidence | Topic + source + freshness filters; mark opinions, official domains, partial/outage states; dedupe original sources |
| AI Analyst | Original product vision | Keyword filters alone do not constitute genuine explanatory AI | Add bounded, source-cited explanation and explicit uncertainty only after data/evidence API passes QA; no invented causality or guaranteed calls |
| Decision Memory / Journal | Decision ID → Paper → execution → outcome | Incomplete user-facing closed-loop proof | Immutable timestamps, owner-scoped reads/writes, traceable errors, link outcome back to decision conditions |
| Academy | 35 chapters + prologue; 9 numerical labs and RU/EN/HY | Dense copy, jumps between locales, earlier mobile sticky anchors | Preserve merged V148, guided plain-language steps, no synthetic exercise labeled actual trading |
| Community | Ideas, Arena, reactions, tags, comments, replies, attachments, moderation | Draft PRs not merged; real RLS 2-owner, signed image URLs and moderator not certified | Publish only after genuine two-account tests, tag truth, no fake users or live chat claims; keep chart snapshots private |
| Membership / Pricing | Free, Plus, Pro, Research proposed tiers and founder offer | Prices experimental, billing off, promo timing not proven | Exact entitlements, accessible disabled states, webhook idempotency, transaction verification, failure/refund handling; no payment activation yet |
| Account / Auth | Dedicated consumer Supabase, OTP, owner workspace | Public signup closed, redirects and actual A/B sessions pending | Real email issuance, allowlisted origin, login/session restore/logout, member A cannot see B, mobile account intact |
| Design System | Graphite/obsidian, subdued oxblood, ivory labels, semantic trends | Competing V6 pink overlays, V147/V141 styles and older institutional CSS | Central token mapping, chrome-only glass, no blur on touch/reduced motion, preserve dark/light market colors; inspect screenshots |
| Operational safety | Existing strict preflight, RLS and build gates | GitHub Actions runner startup_failure; Vercel rate limit | Independent Render QA on immutable commit, TS/Vite/SSR/Chromium, Auth and RLS; fail closed if missing |
| SEO / legal | Landing, Academy, pricing, legal pages | Unchecked canonical/robots, unsupported marketing claims | Correct noindex staging/moderation, structured metadata, public product language and risk disclosures |

## 4. Eye Lite final product layout (one coherent research room)

Top compact market ribbon: source, UTC freshness, selected market, price/24h change, volume, OI, funding.
Row 1: What Matters Now (editorial priorities; NEVER price-impact score) and Market Verification (observed metrics).
Row 2: inspectable event ledger, source passports, data provenance, optional related-asset chart handoff.
Row 3: geographic globe under "Explore Geography" with policy and world modes, expanded only on request.
Row 4: research details/archived events and unavailable-source diagnostics; do not display fake zero counts for unavailable providers.

Every important item: exact original URL + publisher, released-at vs observed-at, coverage, editorial reason, relevant markets as HYPOTHESES, observed pre/post move only when verified, source gaps, conflicting evidence, and "Open in Charts".
Keyword rules are explicitly editorial sorting, not AI confidence / market effect. No retrospective look-ahead in plotted event reactions.
Future AI Analyst: source-grounded summaries, alternative reading, unknowns, human-checkable evidence links; confidence must be calibrated to outcomes before showing percentages.

## 5. Visual contract: authentic VETO / Obsidian

Palette candidates:
- Main background #080A0D
- Surface #121417
- Raised surface #1B1E22
- Borders #34383D
- Interactive oxblood #A04E5A; deeper selected #44252C
- Primary text #EEF0F1; secondary #AEB4BB.
Preserve existing semantic bullish and bearish market colors; do not recolor charts, indicators or price marks.
No broad pink/burgundy background wash. Use restrained frosted glass only on desktop header, floating chrome and opt-in overlays.
Disable blur on touch/coarse pointers, mobile and reduced-transparency preference.
Typography: clear price numerals, legible 12–14 px minimum body where feasible; not a 9–10 px main reading surface on phones.
Tags only for provenance, validity, context, priority, or actionable state; avoid tags as decoration.

## 6. Feature scope: release now vs defer

Release core must include trustworthy chart, Decision/Risk/Paper linkage, Eye Brief, account routing, transparent pricing, legal, error and disconnected states.
Release with explicit beta/disabled states when unverified: community posting, paid checkout, automated founder emails, new signup and full AI Analyst.
Defer live-money execution, fabricated profit snapshots, real-time community chat rooms, 3-trade win promises, capital-flow globe claims, uncalibrated AI probability bars, large-scale universal data coverage and auto-payment without signed webhook validation.
No implied successful trading strategy or guarantee.

## 7. Integration plan with source-of-truth gates

A. Freeze newest known good consumer SSR base and pin its commit SHA; no global redesign or institutional routes.
B. Audit deltas between current v134 and PR #791, #793, #780 and merged Academy V148; classify every changed path as KEEP / PORT / REWRITE / DROP. Resolve overlaps in navigation, routing, pricing, stylesheet imports, Auth and package scripts by code review.
C. Create a new unified candidate from the newer consumer branch, with controlled ports of Community, Commerce and scoped Obsidian. Do not copy outdated Eye V4 over newer V6 or Academy V146 over merged V148.
D. Typecheck, node contract tests, static build and Nitro SSR build on isolated QA. Inspect actual result, not only source assertions.
E. Test whole flows: guest→Charts→Eye→Academy→Pricing, member→OTP→Account→Paper→Journal, chart→Idea Studio→private snapshot→second user access denial, and community moderation.
F. Browser visual suite 320/390/768/829/1440; touch, reduced motion, dual language, dark/light, accessibility and focus/scroll. Inspect screenshot artifacts from real app.
G. Validate Supabase consumer-only URL/key, row RLS, owner isolation, storage signed-url and billing fail-closed. NEVER reapply already-applied community migrations.
H. Pin candidate SHA and Render QA deploy. Get explicit release decision. Promote existing Charts consumer service only after working rollback, monitoring and legal/product readiness.

## 8. Go/no-go checklist — must all be evidenced

- Correct public consumer landing; no institutional Decision Command navigation or auth.
- Guest can reach chart, Eye Lite, Academy and pricing with clear limitations.
- All providers show READY/PARTIAL/UNAVAILABLE truth, accurate UTC timestamps, no fabricated values or hidden stale state.
- Decision/Risk/Paper show closed-candle, costs, rejection reasons; real forward fills, never synthetic wins.
- Actual separate owner A and B Auth OTP, session persistence, RLS protected Paper/Community and storage.
- New registrations remain OFF until actual delivery/redirect checks pass.
- Checkout remains OFF until payments are explicitly authorized, webhook/idempotency/entitlements tested end-to-end.
- Successful full TS, unit, integration, Vite, SSR, authenticated Playwright and touch QA on the final SHA.
- No database mixing, leaks, duplicate API, secrets, institutional Memory schema changes or unauthorized real-money trading.
- Documented deploy SHA, Render live HTTP smoke and reliable rollback.

## 9. Work completed in this branch (not yet shipped)

- Eye editorial rank now validates actual HTTPS source origin rather than a publisher string, and treats crypto exchange incidents as relevant rather than always de-prioritizing security stories.
- Old/future-dated material cannot become fresh priority.
- Trader Brief exposes WHY an item was sorted, source links and a CONTEXT filter.
- Eye V6 pane styling moves toward neutral obsidian with restrained oxblood; chart trend colors unchanged.
- Regression tests updated for forged origins, crypto security and timestamps.
- Next mandatory gate is executable QA on a runner; source edits/commit alone are NOT a production verdict.

## 10. Decision log

No merges, Render deployments, DNS switches, billing activations, secret changes, Supabase migrations, or production user permissions are authorized by this document.
If cross-branch reconciliation fails, preserve the existing public controlled release and ship smaller verified feature units rather than masking failing tests.
