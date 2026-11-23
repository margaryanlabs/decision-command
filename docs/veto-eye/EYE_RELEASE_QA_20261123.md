# VETO EYE — Real Render LABS QA and source integrity

Date: 2026-11-23 (UTC). Target: Draft PR #910, `feat/veto-eye-market-pulse-evidence-20261123`.
Infrastructure: dedicated isolated Render LABS QA services. Main `veto-charts-live` production service and HELIX live execution were NOT touched.

## Evidence matrix

| Verification | Actual evidence | Status |
| --- | --- | --- |
| Native project TypeScript | `npm run typecheck` and `npm run typecheck:charts` in isolated Render builds | Passed on earlier target QA, rerun pending for NASA proxy |
| EYE code-only regression | `npm run test:eye-intelligence` | 124/124 passed before adding three NASA texture checks; rerun pending |
| Real BLS calendar | Live public `bls.ics`, recognizes `US-Eastern` | Passed; on actual SSR API calendar `READY` |
| Real BLS time series | API v1, `CUUR0000SA0`, `LNS14000000`, `CES0000000001` | Passed; actual SSR `OBSERVED` |
| Real BLS release feed | Official `/feed/cpi.rss` returns Atom, parsed with publisher timestamp and strict source-host check | Passed |
| Real Hyperliquid closed candles | 96 consecutive closed BTC 1h bars in opt-in live source probe | Passed |
| Historical analog API | Real `/api/eye-historical-analogs?symbol=BTC` response: 936 closed 1h bars, 888 eligible reference points | `OBSERVED` |
| Market Autopsy API | Real `/api/eye-market-autopsy?symbol=BTC` 1H/4H/24H close-to-close windows | `OBSERVED` |
| Full client/Nitro Vite bundle | `npx vite build` on dedicated Render QA | Passed |
| Public SSR | Isolated /, /eye, /eye-lite and /api/eye-official-macro routes | Accessible |
| Browser hydration & mobile layout | Playwright Chromium on 320, 344, 360, 375, 390, 430, 600, 700, 820, 1024 and 1440 px, keyboard accessibility, no panel overflow, 3 observed BLS cards | All 11 widths passed |
| NASA globe texture delivery | Previous Render SSR returned 404 on /earth/blue-marble.png and /earth/city-lights.png; added fixed allowlisted same-origin Nitro proxy to NASA SVS | Verified by actual Playwright PNG dimension/signature check 2048×1024 |
| Full inherited design-system suite | Older fixed regex assumptions for CSS ordering, public hydration, globe renderer parameters and obsolete Vercel-only texture rewrites corrected under current source contracts | Rerun pending |
| GitHub Actions | `startup_failure` without executed jobs, independent of real QA build | External blocker; NOT passing GitHub CI |
| npm dependency audit | npm install reported 7 moderate advisories | Needs dependency-level triage before security signoff |
| Browser evidence files | QA build writes 390/1440 screenshots to `dist/eye-browser-evidence/` within isolated QA build | Available within build environment, not user library |

## Verified public SSR macro data (current-retrieval vintage, not first release)

- BLS calendar reports `READY`; upcoming employment December 4, CPI December 10, PPI December 15, 2026, all at official scheduled times.
- BLS CPI-U NSA calculated year-on-year: **September 2026** reference month, approximately **3.7377%** (because October 2025 has a documented unavailable comparison observation, not zero).
- Seasonally adjusted nonfarm payroll monthly change: **October 2026, +165 thousand** based on currently retrieved levels.
- Seasonally adjusted unemployment: **October 2026, 4.1%**.
- Market consensus and surprise intentionally absent (`NO_VERIFIED_PRERELEASE_CONSENSUS`). Never substitute a revised API series for first-release archived values or a claimed pre-release consensus.
- These values are observations retrieved during this QA, not guaranteed future readings.

## Corrected bugs uncovered by live QA

1. TypeScript native compilation found five real errors across Impact Graph, BLS calendar and BLS adapter; fixed in branch.
2. BLS iCalendar actually specifies `US-Eastern`, which was missing from the timezone allowlist.
3. BLS .rss endpoints actually emit Atom 1.0 with self-closing link tags and ISO dates; source-locked Atom normalization added.
4. BLS CPI has officially unavailable `"-"` month(s) associated with the 2025 lapse in appropriations; these are now missing values, not zeros, with latest valid reference-month fallback.
5. BLS calendar transiently returned `UNAVAILABLE` on SSR while statistics loaded; aligned source request headers with successful live probe, added bounded source diagnostics and shorter cache TTL for partial outages. Subsequent live SSR returned `READY`.
6. Browser QA initially clicked before React hydration and produced a false failure. The test now waits for hydrated interaction, including Enter-key toggle testing.
7. The Render deployment lacked the earlier Vercel-only image rewrites, causing NASA globe textures to 404. Added fixed two-source Nitro proxy, PNG validation (2048×1024), bounded size, timeout, caching and strict 404 on unknown filenames. Existing client NASA texture paths are unchanged.

## Unchanged risk gates

- The EYE impact graph distinguishes source mentions, topic classifiers, hypothetical channels and observed return associations; no causal claim is inferred by an LLM.
- Historical analogues are descriptive, past-feature-ranked Hyperliquid perpetual histories, NOT future forecasts or event-causal identification.
- No HELIX order, LIVE execution mode, exchange credential, payment, auth, domain, production release or Supabase project modification.
- This PR stays Draft until full source-integrity/release gates and production approval.

## Known scope still incomplete

- International licensed cross-asset data (stocks, yields, FX, commodities); primary official macro providers outside US BLS.
- Archived initial macro vintages and licensed independent pre-release consensus; rigorous econometric causal identification and scenario calibration.
- Real devices including Samsung Galaxy Z Fold 5 hinge postures, accessibility screen-reader pass and production-side performance monitoring.
- GitHub Actions startup failure and npm moderate advisory assessment.

This file records real observed QA outcomes and intentionally does not claim product-wide production certification.
