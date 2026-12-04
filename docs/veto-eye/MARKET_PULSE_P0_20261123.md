# VETO EYE / Market Pulse P0 delivery record — 2026-11-23

## Branch and isolation
- Base: release/veto-charts-v134-production-candidate-20261111 @ d5e913c51a98c9bd3901a87b02c5815a849174d9
- Branch: feat/veto-eye-market-pulse-evidence-20261123
- PR: #910 (Draft)
- Target: existing /eye-lite. No copy/replacement of the institutional terminal.
- No deployment, billing, auth, trading, Exchange Command, HELIX order policy or Supabase changes.

## Implemented source paths
| Area | Files | Operational contract |
| --- | --- | --- |
| Market Pulse engine | src/domain/eye-market-pulse.ts | Source-time and URL gating, explicit asset title mention vs macro-context distinction, research-only pathways, same-venue 24h peer snapshot |
| Market Pulse UI | src/components/charts/veto-eye-market-pulse.tsx and .css | Live-selected instrument, observed mark/volume/OI/funding, source URLs, evidence exploration, peer context, 1H/4H/24H closed-candle panel, responsive |
| Existing page integration | src/components/charts/veto-eye-lite.tsx | Mount within existing Eye Lite flow, navigation anchor, share active market and context |
| Multi-horizon domain | src/domain/eye-market-autopsy.ts | Validate continuous closed Hyperliquid 1h candles, strict 1h/4h/24h close-to-close deltas, bounded source timestamps, reject duplicates/gaps/future or malformed data |
| Read-only server adapter | src/lib/eye-market-autopsy.server.ts | Bounded candleSnapshot with timeout, payload limit, observed instrument gate, cache and request de-duplication |
| Read-only API | src/routes/api.eye-market-autopsy.tsx | Validated symbol, no credentials or execution |
| Regression tests | tests/veto-eye-market-pulse.test.mjs; tests/veto-eye-market-autopsy.test.mjs | Source, time, semantics, candle continuity, stale/failure states, component and route presence |
| Test gate | package.json | Both cases included in test:design-system |

## Explicit semantic distinctions
- **Market observation**: last received Hyperliquid perpetual metadata snapshot; not spot or TradFi.
- **Closed-candle movement**: a separate verified series of consecutive 1h exchange candles, not a live mark quote. 24h close-to-close can differ from the mark/previous-day movement.
- **Publisher context**: original article headline and available source record timestamp; GDELT's first-seen time is not necessarily the author's publication time.
- **Explicit mention**: literal named asset in headline, not a generic keyword-generated asset association.
- **Pathway**: a research hypothesis derived from event category, not proof of impact.
- **Cross-market peers**: same-venue 24h observations; opposite directions do not imply de-correlation.
- **Action**: no trading signal; HELIX is unaffected.

## Acceptance still required
1. Regenerate TanStack routeTree via npm prebuild.
2. Run npm typecheck and full relevant tests.
3. Validate GET /api/eye-market-autopsy?symbol=BTC against actual Hyperliquid market data, plus provider failure.
4. Confirm source timestamps in GDELT/RSS are visibly not overstated.
5. Conduct Playwright layout QA at 320/360/375/390/430/600/700/820/1024/1440 and Galaxy Z Fold 5.
6. Check keyboard, touch, focus, reduced motion, empty and loading states.
7. Review current release branch diff and outstanding parallel PRs before merge.
8. Obtain separate release authorization; PR is NOT production-ready.

## Remaining from the full VETO EYE master mission
**Not implemented by this PR:** global impact graph with validated relationship edges, event-time attribution and expectation baseline, an actual causal identification engine, shock propagation simulation, historical point-in-time analogues, counterfactual research, advanced cross-asset licensed data, AI-grounded daily briefing, alerts, authorization-aware HELIX context transport, production monitoring and empirical model calibration.

These should proceed in future scoped pull requests only when their data contracts and validation methods are determined. Never label a hypothetical event graph as a verified causal model.


## P0 follow-up — source-clock event response research

### Shipped as source code in this Draft branch

| Part | Implementation | Behavior |
| --- | --- | --- |
| Source clock lineage | src/domain/eye-lite-context.ts, src/domain/eye-lite-rss.ts, src/lib/eye-lite-context.server.ts | Publisher RSS: PUBLISHER_PUBLISHED. GDELT: INDEX_FIRST_SEEN. Same-URL dedupe prioritizes publisher timestamp so index-first-seen is not called a publication time. Older unknown records: UNSPECIFIED. |
| Event study domain | src/domain/eye-event-reaction.ts | Observed close-to-close 1m changes 15 and 60 minutes before and after the last completed minute preceding a source record. Validates contiguous OHLC windows and source-clock metadata. |
| Research adapter | src/lib/eye-event-reaction.server.ts | On-demand Hyperliquid 1m closed bars, 48h event age gate, venue instrument verification, bounded fetch, cache and in-flight deduplication. Event IDs must match retrieved source records; arbitrary client times not accepted. |
| Research API | src/routes/api.eye-event-reaction.tsx | GET symbol + eventId, read-only, unknown events return 404 rather than invented results. |
| Event response UI | src/components/charts/veto-eye-event-response.tsx | Only fetched when the user selects Measure reaction; shows before/after 15m and 60m, publisher-vs-index time type, error and insufficient data. |
| Regression tests | tests/veto-eye-event-reaction.test.mjs | Complete/partial/gapped windows, open candles, malformed data, mismatched venue/source IDs, clock drift, RSS timing, injection-free read-only contract. |

### Research interpretation and limitations
- The event clock is **a source record timestamp**, not necessarily the first time markets learned the underlying information.
- Especially for GDELT INDEX_FIRST_SEEN, a calculated after-return is not an event impact estimate or causal attribution.
- The 1m sample anchored immediately before the source timestamp and every +/- window contains only consecutive, fully closed exchange bars; missing data means NOT_MEASURED, never interpolated.
- Only the Hyperliquid perpetual instrument universe is covered by this feature. No spot, stocks, bond data or globally licensed macro release consensus is claimed.
- Reactions are measurements to investigate, not an AI decision, confidence score, forecast, correlation or HELIX trading signal.
- Automated tests added to test:design-system, but GitHub Actions startup_failure prevents claiming CI green or TypeScript/browser certification. Real provider and mobile QA remain release gates.

### Current release policy
No merge/deploy to vetointelligence.com, no change to Render LABS production, no live HELIX orders. Complete full test and live-source QA before seeking deployment approval.


## P1 follow-up — Relationship Lab + Challenge Desk (same Draft PR)

### Quantitative relationship research
- \`src/domain/eye-cross-market-relationship.ts\`: same-venue Hyperliquid perpetual pair with strictly aligned **closed 1h log returns**. Computes Pearson r for **last 24 hourly returns**, **preceding 24 hourly returns**, and **last 168 hourly returns**, each only with enough consecutive history. Sample sizes are displayed; a zero-variance series yields undefined correlation, never a fabricated 0.
- \`src/lib/eye-cross-market-relationship.server.ts\`: validated two-instrument admission against current Hyperliquid universe, bounded parallel candleSnapshot requests, timeout, cache and capped memory.
- \`src/routes/api.eye-cross-market-relationship.tsx\`: read-only API with safe instrument guards; no arbitrary external provider URLs.
- \`src/components/charts/veto-eye-relationship-lab.tsx\` + scoped CSS: opt-in peer investigation, bilingual windows, real r values, sample count, 24h-versus-previous-24h difference, source close timestamp and warnings about non-causality.
- \`tests/veto-eye-relationship-lab.test.mjs\`: positive/negative correspondence, observed period-to-period inversion, timestamp gaps, stale prices, duplicate/future/malformed candles, invalid response data, zero variance, accessibility/source-only contract.

### Research Challenge Desk
- \`src/domain/eye-hypothesis-challenge.ts\`: deterministic evidence/challenge cards for **peer direction** (aligned / mixed / insufficient), **direct asset source mentions** (mention / absent from sample / unavailable) and **contradictory 4h/24h closed-candle observations** (opposite / aligned / insufficient).
- \`src/components/charts/veto-eye-challenge-desk.tsx\` + scoped CSS: premium concise 3-card international UI with explicit competing interpretations, evidence boundaries and next verification steps. Never uses a fabricated LLM confidence value.
- \`tests/veto-eye-hypothesis-challenge.test.mjs\`: conflict, incomplete data, direct mention, timeframe contradictions and no-order-invocation checks.

### What this does NOT establish
- Pearson r is sample linear dependence, **not causal impact**. Even high absolute r does not establish who leads, structural breaks, risk-on/off classification or profitable trading.
- Rolling windows can change due to data volatility, small samples and common external drivers. A 24h-to-previous-24h difference is exploratory and is not a calibrated change-point test.
- This lab currently compares **Hyperliquid perpetual contracts only**. It does not yet imply access to Nasdaq, Treasury yields, gold, FX, capital-flow networks or licensed news events.
- Challenge Desk uses real observations to propose tests; it is not an autonomous causal discovery agent, a validated prediction model or permission for HELIX to trade.
- CI/TypeScript/browser/live integration gates remain mandatory prior to merge or production deployment.


### Latest UX and integrity refinements
- Relationship Lab selects from the entire *observed* Hyperliquid perpetual universe, while the overview continues to show only a compact selection.
- An inline two-node financial relationship graph is drawn **only when a 24-hour Pearson coefficient is actually measured**. The edge's opacity reflects absolute measured r; no arrowhead, claimed causal direction, guessed market linkage or fake asset is permitted.
- Closed hourly candle timestamps must match UTC hour boundaries, and the client rejects values whose last exchange close is off-grid.
- Source-verified API count, numerator, timestamp and instrument checks were tightened for strict TypeScript compatibility.
- Standard design-system test gate includes **five** EYE regression test files; no unrelated Charts QA script is changed.


## P1.5 — Global Impact Graph and Causal Identification Gate

This section supersedes earlier statements in this delivery record that no impact-graph functionality exists. A limited **source-backed research graph** is implemented. A globally validated causal-impact model is **not** implemented.

### Source-backed multi-market event graph
- \`src/domain/eye-impact-graph.ts\`: event, economic-topic, possible-channel and asset node types. Typed edges explicitly distinguish:
  - \`LITERAL_SOURCE_MENTION\`: an instrument literally named in a publisher headline (source-text observation, **not** market impact).
  - \`HEURISTIC_CLASSIFICATION\`: topic assigned by existing keyword rules; may be inaccurate.
  - \`POTENTIAL_TRANSMISSION\` and \`HYPOTHETICAL_EXPOSURE\`: research hypotheses requiring econometric verification, **not** verified causal links.
  - \`EVENT_WINDOW_OBSERVATION\`: an already verified on-demand 15m/60m closed-candle return around a source-record time; not a causal estimator.
  - \`MEASURED_RETURN_CORRELATION\`: an already verified, aligned hourly-return Pearson coefficient from Relationship Lab; association only.
- The graph uses the existing fresh, publisher-grounded Eye Lite news context, not generated articles. It includes events across macroeconomics, energy, geopolitics, equities and crypto rather than only headlines naming the selected BTC/ETH asset.
- Bounded, deterministic event selection: prioritizes direct asset mentions, then time-sorted topic diversity, then remaining recent source events; maximum 10 event nodes. Source ID, HTTPS URL, publication/index time basis and timestamp are retained.
- Its temporal coverage is limited to the existing last-48h available RSS/GDELT context. No claim of comprehensive news or worldwide market data.
- Market and event observations are admitted only from existing read-only verified inputs. Measurements expire after 3 minutes; missing, unsafe, stale or unmeasured edges cannot become observed.
- \`src/components/charts/veto-eye-impact-graph.tsx\` and CSS: progressive-disclosure global event paths, linked source URLs, topic/edge filters, inspectable relationships, source-clock chronological timeline, explicit bilingual provenance and evidence inspector.
- The timeline is **chronological, not time-to-scale**. Indexed-first-seen articles are not called original event timestamps.
- The current visualization is a typed staged evidence graph, not a geographic causal network or inter-country monetary capital flow map.

### Causality Gate (scientific review prerequisite)
- \`src/domain/eye-causal-evidence-gate.ts\`: source clock, explicit asset connection, measured market response, missing defensible comparison baseline, and unaddressed confounders. The verdict explicitly remains **NOT_CAUSALLY_IDENTIFIED**, even when price responses or correlations are measured.
- The graph inspector presents each check as RECORDED, LIMITED or MISSING, with bilingual evidence gaps and necessary scientific steps to attempt identification.
- This is not an estimated treatment effect, calibrated probability, directional forecast, real-time shock propagation model or proven causal inference system. It is the fail-closed prerequisite for future empirically validated causal research.

### UI integration
- Market Pulse stores on-demand validated results from Event Reaction Study and Relationship Lab and passes them into the graph. Without real measurements, the graph shows no measured edges.
- Events from the broader global news feed can also launch Event Reaction Study even if absent from the selected-asset Market Pulse top-news shortlist.
- Added test files: \`tests/veto-eye-impact-graph.test.mjs\` and \`tests/veto-eye-causal-evidence-gate.test.mjs\`. Total seven EYE-domain test files registered into the existing \`test:design-system\` gate.
- Closed-candle autopsy also gained an empty-finalized-bars guard for responses containing only an open candle.

### Release boundaries and pending acceptance
All work remains in isolated Draft PR #910. No merge, production release, payment changes, account or Supabase migrations, execution-mode changes or HELIX orders. Native TypeScript build, full automated suite, live Hyperliquid data QA, source-feed review, mobile/Fold/browser UX QA, and formal release authorization are **not yet complete**. GitHub Actions startup failures are not equivalent to passing tests.

Next genuine research tasks remain: timestamped official macro releases with consensus and revisions, point-in-time historical storage, cross-asset licensed data, controlled event studies, statistical significance and multiple-testing correction, validated shocks and counterfactual baselines, geographic exposure semantics, and governance-aware HELIX analytics.

## P2 — Historical Parallels: observed market-pattern analogues

This implements historical market-pattern similarity for a confirmed Hyperliquid perpetual instrument, NOT historical news-event matches or an econometric causal forecast.

### Technical scope
- src/domain/eye-historical-analogs.ts: continuity and UTC-alignment checks for completed 1h candles; calculates at-anchor 4h and 24h returns, and 24h realized log-return volatility. Candidate similarity uses only past features, with predeclared scaling.
- Selection: up to 5 anchors at least 48 hours apart, with completed subsequent 4h and 24h outcomes. Requires at least 48 eligible anchors and at least 3 separated matches; selection uses no future outcome.
- Outcomes: observed follow-through 4h / 24h, 25-point path for each sample; median / min / max and positive count are descriptive, not an expected-profit figure or win probability.
- src/lib/eye-historical-analogs.server.ts: on-demand 1h Hyperliquid candleSnapshot (up to approximately 39 days), provider universe guard, timeout, response cap and bounded server cache.
- src/routes/api.eye-historical-analogs.tsx: source-guarded, read-only research endpoint; no auth changes, secrets, live orders, payments, Supabase or HELIX execution code.
- src/components/charts/veto-eye-historical-analogs.tsx and .css: responsive opt-in evidence panel, verified historical dates, 24h trajectory sparkline, sample counts, source and methodology disclosure, English/Russian.
- src/components/charts/veto-eye-market-pulse.tsx and veto-eye-impact-graph.tsx: navigate from impact inspector to the historical analogue panel; reset results on market switch.
- tests/veto-eye-historical-analogs.test.mjs: sample selection, outcome validation, gaps, invalid OHLC, open candles, duplicate records, stale/symbol-mismatched response and UI integration.

### Research limitations
- These are market-regime patterns, not time-verified analogues of the economic event in the headline.
- 48h anchor spacing reduces overlap; it does not guarantee statistical independence. A small selected sample cannot justify a forecast, calibrated confidence or trading edge.
- Similarity weights are heuristic and require walk-forward out-of-sample calibration and comparisons with naive baselines.
- No licensed historical stocks/bonds/commodities/FX, macro consensus, macro revisions, historical event archive or counterfactual estimator is claimed.

### Current release gate
- Executed seven targeted calculation assertions over the actual GitHub domain source after stripping TS-only annotations: five matches with valid report, short history, duplicate, open hour, stale and symbol mismatch all passed.
- Full native TypeScript compile, complete automated regression, live Hyperliquid verification and cross-device UX acceptance remain unverified.
- PR stays Draft, production unchanged.
## P3 — Official Macro Release Desk / US Bureau of Labor Statistics

### Real sources and constraints
- Primary public BLS schedule: https://www.bls.gov/schedule/news_release/bls.ics (RFC 5545 iCalendar), with America/New_York timezone and a separate UTC display. Calendar time means SCHEDULED, not proof a release actually occurred.
- Primary RSS release announcements: https://www.bls.gov/feed/cpi.rss, https://www.bls.gov/feed/empsit.rss and https://www.bls.gov/feed/ppi.rss, host-pinned to bls.gov and classified as MACRO in the current source evidence graph.
- Official BLS public API v1: https://api.bls.gov/publicAPI/v1/timeseries/data/ (one batched public POST). Handles both BLS Results: [{series: [...]}] and Results: {series: [...]} response shapes.
- The current BLS API provides potentially revised latest time-series observations, NOT an immutable first-release historical archive, and NOT market survey consensus.

### Implemented code
- src/domain/eye-macro-calendar.ts: strict BLS CPI / Employment Situation / PPI calendar parser, DST-safe America/New_York timestamps, deduplication, freshness, ICS validation, no inferred release times.
- src/domain/eye-macro-statistics.ts: exact source series CUUR0000SA0 (CPI-U unadjusted level -> same-month YoY percent), LNS14000000 (seasonally adjusted unemployment rate), CES0000000001 (seasonally adjusted nonfarm payroll level in thousands -> monthly change in thousands). Monthly period and index formula are explicit; unverified, duplicate, stale or invalid source data fails closed.
- src/domain/eye-official-macro.ts: validated API envelope, explicit consensusSource=null and NO_VERIFIED_PRERELEASE_CONSENSUS.
- src/lib/eye-official-macro.server.ts and src/routes/api.eye-official-macro.tsx: public read-only bounded BLS adapter, no secrets, guarded JSON/ICS, cache and timeout; independent failure states for schedule and statistics.
- src/components/charts/veto-eye-official-macro.tsx and .css: opt-in premium bilingual Macro Release Desk with scheduled date in ET and UTC, current-vintage observed statistics and official BLS links; unavailable consensus, surprise and first-release initial values visibly blank.
- src/components/charts/veto-eye-market-pulse.tsx and veto-eye-impact-graph.tsx: new official macro panel, accessible directly from the global macro event inspector.
- src/domain/eye-macro-surprise-gate.ts: future-ready strict contract computes first-release minus consensus ONLY if an archived BLS original-vintage record and an independently approved provider captured the forecast BEFORE the release. No configured consensus vendor means the correct live result is always unavailable.
- tests/veto-eye-official-macro.test.mjs and tests/veto-eye-macro-surprise-gate.test.mjs: EST/EDT, official series math, BLS API v1 response wrapper, missingness, stale/duplicate/forged data, host pinning, source classification, future-leakage and prerelease-consensus policy.

### Scientific provenance
- The official-calendar timestamp is not the publication timestamp. The series observation's reference month is not its original public release date.
- The BLS-v1 latest CPI YoY measure is computed from current NSA CPI-U index values, not an original-news-release CPI statistic captured at the time. Payroll change is the difference between current retrieved SA employment levels, in thousands, not a market forecast.
- BLS does not supply third-party pre-release median forecasts; consensus and surprise are neither estimated nor fabricated. MacroSurpriseGate will remain closed until original-release vintages and an authorized independent consensus archive exist.
- This initial official macro source is United States BLS only; Fed, BEA, ECB, Eurostat, BoE, OECD, World Bank and globally licensed historical markets are not implemented by this tranche.

### QA and release
- Executed isolated logic checks over actual current GitHub calendar and statistics domain source after TS-only annotation removal: EST/EDT, CPI/SA unemployment/monthly payroll, both BLS result envelope shapes, stale/forged and absent consensus; 10/10 latest assertions passed.
- The existing standard design-system gate is extended by two new test files; total 10 EYE regression files.
- Full native TypeScript compilation, complete Node regression, live BLS API and ICS responses in Render, browser/mobile/Fold QA and security/performance verification still require confirmation.
- PR #910 remains Draft and NOT production-ready; no release, live HELIX order, billing or Supabase changes.
## P3 QA addendum — actual Render LABS source checks and native build

### Strict compiler and inherited test suite
- Isolated Render QA service `srv-dc1refnf3r2c73dhscog` compiled commit `4233a79` with native `npm run typecheck` and `npm run typecheck:charts`; native TypeScript exposed five actual defects in `eye-impact-graph.ts`, `eye-macro-calendar.ts` and `eye-official-macro.server.ts`. They were corrected in the EYE feature branch.
- Subsequent full `test:design-system` passed both native TypeScript checks but did not complete: four legacy globe/satellite style/navigation assertion tests fail against the current baseline, unrelated to new official macro data. Failure cases: `Touch and safe-area safeguards load after every visual layer`, `VETO Eye has a standalone public route`, `Globe event observations are source-driven` and `satellite assets use exactly two pinned official NASA imagery endpoints`. Do not silently rewrite production globe or Vercel mappings to pass obsolete regexes.

### Source-format corrections from actual Render LIVE HTTP probes
- BLS `.ics` uses `DTSTART;TZID=US-Eastern:YYYYMMDDTHHMMSS`. Added explicit source timezone support; schedule is never treated as proof of original publication.
- BLS `/feed/cpi.rss` is actually an Atom 1.0 feed (namespaced `<feed>`, `<entry>`, self-closing `<link href>` and ISO 8601 `<published>`); source-host pinned Atom parsing added alongside ordinary RSS.
- The public BLS current CPI-U series contains official unavailable months (`value: "-"`), including October 2025 from the lapse in appropriations. `-` is missing, NEVER zero. When the most recent YoY denominator is unavailable, report the latest actually comparable month instead of fabricating a recent YoY. In live QA the latest comparable CPI YoY period was September 2026.
- Added regression cases for all three source-format situations and a separately registered opt-in `tests/veto-eye-live-providers.test.mjs`; public-source tests execute only when `VETO_EYE_LIVE_PROVIDER_QA=1`, preventing flaky normal test jobs.

### Verified targeted QA — Render static compile gate
- Service `srv-dc1riulg1s2s73e6j3gg`, commit `5737bf4`: **npm run typecheck PASS**, **npm run typecheck:charts PASS**, **npm run test:eye-intelligence PASS 124/124**, **Vite/Nitro full client+SSR build PASS**.
- All four actual live-provider probes PASSED: `BLS_ICS_LIVE_OK 4`, `BLS_V1_LIVE_OK` (CPI September 2026, payroll and unemployment October 2026), `BLS_ATOM_LIVE_OK 1`, `HYPERLIQUID_1H_LIVE_OK 96` closed hourly BTC candles.
- Static Render QA is a compiler/build gate only: Nitro SSR API/public routes require a running web service. A free SSR QA service is being checked separately. This is NOT evidence of mobile browser or live endpoint acceptance yet.
- The release stays Draft until the inherited baseline regression failures are reconciled and actual SSR/browser/responsive QA clears. Production Render LABS and HELIX live execution remain unchanged.