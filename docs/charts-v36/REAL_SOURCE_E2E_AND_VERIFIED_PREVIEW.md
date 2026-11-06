# VETO Charts V36 — Recorded-source integration and verified preview

Date: 2026-11-06. Scope: isolated draft PR #719 in
`margaryanlabs/decision-command`. No main/production merge or billing change.

## Actual hosted deployment evidence (not the current branch head)

Vercel deployment `dpl_6s8ZaagLfGRgyFtJreghKkSodFub`, Git SHA
`21fe2e873f84acbcfca3cf786017752a20300516`:
- Host deployment state: **READY**.
- Protected preview homepage: returned HTTP **200** to the authenticated
  Vercel deployment fetch. The HTML referenced compiled, hashed JS and CSS.
- Its JS asset returned HTTP **200** and contains `VETO NOW`,
  `data-v30-now`, `Follow condition`, cross-market Watch, local archive
  conflict handling and the source receipt.
- Its CSS asset returned HTTP **200** and includes `v30-now`, Watch notice
  styles and responsive rules.

This is evidence the deployed **React bundle exists**, but it is **not**
a completed Android/browser interaction audit. Source commits created after
`21fe2e` (including this V36) have NOT been verified in that artifact.
The old tab title in the deployed artifact still read V28; source was
corrected in this branch to an evergreen Charts product title.

A temporary protected-deployment share URL was made available in the current
ChatGPT conversation. It expires and is intentionally **not persisted in
this repository**.

## V36 changes in the PR branch

1. Repaired `tests/veto-charts-watch-now-browser.mjs`, which previously
   queried an invented desktop `Workspace modes` navigation. The actual
   V18 navigation is named `Workspace sections`. The test now sets the
   legitimate persisted chart workspace preference to Intelligence and
   asserts `data-workspace-mode="intelligence"`, including after reload.
   This does not seed or fake any Watch archive entries.
2. Added release source contract coverage preventing that broken navigation
   from being reintroduced.
3. Changed the isolated review HTML tab title to
   `VETO Charts — VETO NOW & Watch Center | Preview`, retaining
   `noindex,nofollow`.
4. Added `tests/veto-charts-now-recorded-market.test.mjs` with 4 native
   Node regression tests that process the real recorded BTC/4h Hyperliquid
   fixture through `analyzeAutoChart`, `analyzeChartStructure`,
   `buildChartIntelligence`, `buildChartScenarios`, `buildVetoNow`,
   `resolveWatchSelectedLevel` and `createScenarioWatch`.
   Cases: (a) closed-candle integrity and evidence provenance,
   (b) exact NOW→Watch threshold and unconfirmed initial state,
   (c) source staleness withholds the result, and
   (d) a corrected already-closed candle invalidates the previous
   chart-slice identity.
5. The recorded-source test is registered in `test:auto-charts` and
   the existing preview-contract tests protect that production QA gate.

The recorded fixture contains 241 genuine captured source rows, of which
240 were closed at its historical capture clock. Independently examining
the original confirmed-pivots grouping found one support and four resistance
clusters available at that time. This preflight is a JS calculation and
**not a full execution of the new native four-case test**.

Syntax parsing of the new source integration test, modified browser
script and contract test succeeded. Source-level contract checks passed.
The full native four-case test, complete Vite rebuild for this V36 head,
Playwright flow and physical Android were **not executed** in this turn.

## Required gate before releasing the exact V36 head

```sh
npm ci --no-audit --no-fund
npm run build:charts-render
npm run qa:charts:production
```

The first build includes TypeScript, full auto-chart suite (including
recorded-market integration), security tests, app TypeScript checks and
the review artifact. QA also includes the separate real React Playwright
Watch scenario (390px/1440px). An earlier READY preview is not sufficient
to certify a later commit.

## Hosting notes

- The latest Vercel manual preview request for this branch was blocked by
  the account's daily deployment API quota (HTTP 402), although a separate
  automated Git preview for a previous SHA subsequently reached READY.
- Render My Workspace Hobby already has 25/25 services; a proposed separate
  static QA site was rejected. Existing Render previews were left untouched.
- No new permanent domain, server watcher, Telegram push, brokerage
  execution, probability claim or paid customer launch is part of V36.

**Release remains DRAFT.** Verify CI and mobile/browser results for the
exact target commit before merging or marketing the feature as complete.
