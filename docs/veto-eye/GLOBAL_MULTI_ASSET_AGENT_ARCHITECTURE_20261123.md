# VETO EYE — Global Multi-Asset Intelligence Network

Date: 2026-11-23 · Feature branch: `feat/veto-eye-market-pulse-evidence-20261123` · PR #910 (Draft).

## 1. Positioning and commercial boundary

**VETO EYE** is the source-led global-observation and research-coordination surface of the VETO ecosystem. It is not VETO AI, not a crypto-only trading page, and not an autonomous execution engine. Its promise is to inspect macro releases, company and market narratives, global events, cross-market hypotheses and independently measured reactions.

The cross-product journey is EYE evidence → investigate with VETO Markets → validate instrument thesis in VETO Charts → governed decision/control in HELIX Private where explicitly eligible. Existing payments, pricing, subscription entitlements, checkout flows and live trade permissions are out of scope for this PR; do not create new sales claims or bypass provider controls.

## 2. Implemented in the current tranche

- New `src/domain/eye-global-research.ts`: deterministic source-linked routing for **seven** domains: macro/policy, equities/indices, rates/bonds, FX, energy/commodities, world/geopolitics, and digital assets. The research selector defaults to macro, never Bitcoin.
- Uses the existing validated EYE headline context and source timestamps. The publisher clock and GDELT first-indexed clock remain distinguished. Only bounded HTTPS source URLs and near-term headline timestamps enter the research desk; `assets[]` topical suggestions are intentionally ignored as proof of exposure.
- **Research quotes are never generalized across venues.** The only measured tape reported inside the new router is a fresh selected **Hyperliquid perpetual** with a matching server timestamp, clearly labelled as perpetual and not spot. Other asset classes show `Not measured in EYE` pending their specific verified source and license contracts.
- Four source- and market-based research tasks and a fifth WAIT decision gate expose what has evidence vs which step is only an open research task. These are **role contracts, not actual deployed autonomous LLM workers**. No activity counts or completion status are fabricated.
- New `src/components/charts/veto-eye-global-research.tsx` with its own responsive `css`: seven selectable research cards, source evidence with origin dates and links, distinct market quote states, investigative questions, transparent workflow and routes to the existing Markets/Charts/HELIX surfaces.
- The global desk appears **before** the Hyperliquid-specific Market Bar in `src/components/charts/veto-eye-lite.tsx`. The existing market card is relabelled `Digital assets · venue observations` with explicit perpetual/venue scope. Existing sections, globe, Macro Desk, Impact Graph and News Board remain intact.
- English and Russian public copy now lead with global markets and evidence instead of a selected crypto asset. Product name stays **VETO EYE**; technical paths and API names containing `lite` remain stable for compatibility.
- `tests/veto-eye-global-research.test.mjs` exercises source taxonomy, headline URL/time gates, explicit source clocks, shared macro/FX story classification, quote/venue freshness, zero invented TradFi prices, WAIT/agent execution disclaimer, and UI/navigation contracts.

## 3. Parallel work / integration gate

| Branch/PR | Implementation visible there | EYE integration rule |
| --- | --- | --- |
| Global Markets PR #918 | 89-asset research catalog, official ECB daily FX reference and licensed OHLC adapter | Integrate after the source interfaces and canonical identifiers are merged and tested. Until then EYE must not claim live cross-asset quotes |
| Exchanges PR #913 | Venue capabilities and customer account/trading admission gates | EYE may navigate to products but cannot imply EYE itself creates orders or bypasses exchange permissions |
| HELIX Private PR #915 | Institutional research, member access, trading command | Hand off only source-linked research. HELIX decides permissions and execution separately |
| VETO Invest PR #920 | SEC current annual statements and DCF / reverse DCF, stacked on another PR | Link to Investments only after it lands in the actual release route tree; do not treat DCF as a future-return forecast |

## 4. Real multi-agent orchestration architecture — next implementation phases

**Phase A — canonical source ledger:** versioned `ObservationPassport` with immutable source URL/provider, exchange and instrument identity, original observation/retrieval clocks, granularity, currency, adjustment, release vintage, license, data confidence and accepted/rejected validation. A news headline is not a measured quote.

**Phase B — governed task routing:** `Source Verifier` establishes source identity, `Macro & World Research` fetches official releases, `Cross-Asset Analyst` compares only synchronized licensed observations, `Hypothesis Challenger` looks for contradictions and alternative scenarios, `Risk Firewall` turns insufficient observations into WAIT, and `Decision Memory` records inputs/changes/outcomes. Each must output status, provenance, dependencies, null/error on absence and a bounded cost/time budget.

**Phase C — multi-agent service execution:** connect only to actual server-side, tenant-scoped models/agent infrastructure after credentials, egress policy, budgets and audit log are reviewed. Require idempotent research jobs, human interrupt/cancel, retrieval injection isolation, cross-tenant segregation and no exchange execution permission. Do not display fake agent activity before this service runs.

**Phase D — market intelligence depth:** scheduled official statistics (BLS existing; ECB PR #918 when merged), event release vintages and independently timestamped consensus, SEC original filings, validated cross-asset snapshots, risk/asset graph, independent event-study baselines, walk-forward testing, transparent confidence and no unverified causal claims.

**Phase E — commercialization:** Evidence Passport/Global EYE can remain a trustworthy public entry point. Premium research depth and export may be gated only by existing server-authorized entitlements; pricing and payment changes require separate commercial verification. Lead-to-product routes must be measurable with existing analytics and not be hard-coded offers or financial return claims.

## 5. Release gates

1. Keep PR #910 Draft. Check HEAD and the simultaneous PRs before merging; never force-push or revert parallel components.
2. `typecheck`, `typecheck:charts`, `test:eye-intelligence`, full `test:design-system`, `npx vite build`, opt-in real BLS/Hyperliquid provider QA.
3. Responsive browser checks on 320, 344 (folded), 360, 375, 390, 430, 600, 700, 820, 1024 and 1440 px, with keyboard navigation, source links, live/empty/stale/error states and no overflow.
4. Validate commercial routing to Charts, Markets and HELIX, real entitlements and no accidental live order dispatch.
5. Deploy to Render LABS only after release signoff; production main service and domain are not changed in this PR.

**Scientific disclaimer:** The new research workstreams are deterministic evidence triage, not autonomous AI agents. Headlines show *possible research connections*, not measured capital flows, causal impacts or price projections.
## 6. Confirmed QA evidence for this tranche

- Independent Render LABS full gate on commit `c9de46f785e7ddf88ce6f37edcb3fa98b71f10a1`: native `npm run typecheck` **PASS**, `npm run typecheck:charts` **PASS**, `npm run test:design-system` **481 tests / 481 pass / 0 fail**, and complete Vite/Nitro build **PASS**.
- Dedicated Chromium browser gate on follow-up commit `3c955cfd2ce845ee11b0650e3bd5b59f2661cd60`: 11 widths (320, 344, 360, 375, 390, 430, 600, 700, 820, 1024, 1440px); 7 global research lens cards on each; global research panel and Macro Desk each **0px horizontal overflow**; three real BLS metrics; calendar available; **0 unhandled JS errors**.
- Browser interactions explicitly select Equities then Digital Assets then return to Macro on 390 and 1440px; `aria-pressed` state and research content update verified. Keyboard Macro Desk toggle, actual same-origin NASA PNG build artifacts and live Hyperliquid/BLS source checks remain in the gate.
- The browser follow-up modified only the QA regression script; product modules already passed native types and the full 481-test gate. Screenshots of new panel on 390 and 1440px are QA build artifacts, not published marketing mockups.
- Open advisories: npm dependency audit reports seven `moderate` findings; GitHub Actions has previously failed to start before jobs. Independent Render gate results do not replace a security or production release review.
- **Production remains unchanged.** Scope is client-side source-linked research routing and product navigation; not model deployment, live cross-asset quote licensing, payments or trades.
## 7. Global evidence integrity, export, and parallel HELIX integration

- Fixed overly broad commodity/FX/bond regexes: English macro words are now token-bounded (for example `corporate` no longer matches `rate`; generic supply-chain stories are not automatically commodity evidence). Each displayed cross-lens association now states whether it is a `TOPIC_CLASSIFICATION` or a `HEADLINE_KEYWORD` hypothesis. Neither is an independent fact check or causal impact.
- A stale cached news snapshot no longer marks the SOURCE research role `SOURCE_OBSERVED`; it remains `NOT_MEASURED`. Digital-asset quote observations remain strictly source/venue/time gated and never fabricate non-crypto quotes.
- Added `src/domain/eye-evidence-passport.ts` and an accessible `Copy JSON` control. An exported Evidence Passport includes public headline titles, original HTTPS URLs, original clock semantics, topic-match basis, scope, quote provenance when actually observed, five research states, and explicit noncausal/nontrading constraints. This is a local browser copy; it does not send user data to an AI provider, open orders, or claim agents ran.
- New regression checks cover English word-fragment false positives, missing/stale evidence, no fabricated equity pricing, source-labeled passport serialization, disabled autonomy and safe commercial navigation. Chromium browser QA verifies actual JSON clipboard content after selecting the Equities lens.
- Merged the feature branch with synchronized release commit `398fad955156e7214751cf01b6a0fc1a0074e9ac` using merge commit `6859546784abd12f2199bfca2afed7656d9ea865`. Only `package.json` overlapped: preserved upstream `test:helix`, the EYE `test:design-system`, and `test:eye-intelligence`. No conflicting HELIX source files were overwritten. Branch diff against this release has 75 EYE-scoped file changes and no HELIX source changes.
- Independent Render LABS integration QA against merge `6859546`: native TypeScript checks passed, `test:design-system` **485/485 passed / 0 failed**, and Playwright browser suite completed on 11 viewport sizes, including the original six-stage macro research and 7 global research lenses, keyboard interactions, HTTP-sourced NASA PNG, and actual clipboard export. At the time of this appendix, final Nitro build packaging was still being verified.
- Release blockers unchanged: GitHub Actions shows `startup_failure` before jobs; npm installation reports **7 moderate severity advisories**. Full dependency advisory triage and production telemetry are not signed off. Cross-market feeds and autonomous agent execution depend on separately verified supplier/service integration.

**Production / account state:** Main VETO Charts service on Render LABS, live HELIX execution permissions, payments and Supabase remain unchanged. PR #910 stays Draft; do not infer a production release from a successful QA build.