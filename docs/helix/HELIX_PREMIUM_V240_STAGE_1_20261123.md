# HELIX Private V240 — Premium Experience / Stage 1

Date: 2026-11-23
Branch: `ux/helix-private-premium-experience-v240-20261123`
Source base: `release/veto-charts-v134-production-candidate-20261111` @ `46badf2b506b364bb4a712359166ec5b925ead1a`
State: **Draft implementation — NOT deployed**.

## Owner brief

Build HELIX Private as a world-class $149/month autonomous trading-intelligence experience. Live must be first-class; Paper/Research secondary. Preserve the existing live exchange infrastructure, broker controls, strategy checks, venue permissions, risk contracts, connected account histories, and existing Command Center. Avoid a technical-incident-looking primary customer UI, but never hide actual account failures, missing permission, stale data or order status.

## Conflict audit before changes

- #929: merged and deployed HELIX V231 risk/design/real exchange UX.
- #938: merged latest release recovery restoring the original HELIX Command Center after an unsuccessful mandatory paid Explorer; specifically guards against hiding original sections or live default.
- #915: historical design exploration and member gate; its earlier route gate was superseded by #938 and is **not** reintroduced in V240.
- #935/#939 and #913 work on Global/Scalp/Exchange in parallel. This patch touches none of their market gateways, exchanges, trade handlers, shared live trading lab, Supabase, billing, accounts or Render.
- Latest release branch was rechecked before branching; preserve #938 recovery as source-of-truth for the user-facing default screen.

## Stage 1 — code implemented

1. Route-scoped obsidian/graphite/burgundy command UX, with sober neutral text and no rose-colored decorative controls.
2. Desktop left navigation and compact horizontal scrollable mobile/Fold navigation, preserving all old operational sections.
3. Live Trading control appears first, remains the default; Research/Demo has explicit virtual-capital semantics and no implied exchange orders.
4. New opt-in Discover HELIX view (`/helix-private?view=explore&mode=live`) with product story, decision loop, documented historical research datasets, venue-specific execution explanation, membership detail and return to Command Center.
5. Quick-start links on Live Overview to the **existing** Exchange Hub, risk controls and position/order ledger.
6. A minimal scoped visual override for the existing Paper Risk Mandate, without modifying risk ceilings, persisted fields or order permissions.
7. New regression test `veto-helix-premium-experience-v240.test.mjs` registered in `test:helix`.
8. HELIX Live Operations: replaces developer-oriented top-level labels with account/strategy/market wording; if no active Mainnet account records are returned, gives a direct Exchange Hub recovery action. The actual zero values, unknown readiness and deeper diagnostics remain visible and unaltered.

This is an **additive first release slice**, not an assertion that the final marketing landing, paid entitlement split, new chart terminal or Live end-to-end performance infrastructure has been completed.

## Facts and claims

- `$149/month` comes from the existing `HELIX_MEMBERSHIP_PROPOSAL` constant. Billing checkout remains as it was.
- Existing `HelixResearchScale` carries historical VETO research snapshot 674,802,060 as a dated, previously reported metric, with a disclosure. It is not a current validated database census, count of HELIX live orders, independently verified strategy performance, nor present retention proof.
- Source-specific archived study counts remain distinct; the newly added decision loop is a *methodology diagram*, not a signal or execution chart.
- Actual Live authority continues to be enforced by the existing server with venue, account, order and risk checks.

## Quality gate before merge / production

- [ ] `npm run test:helix` (including V231 and V240 contracts).
- [ ] `npm run typecheck` and `npm run typecheck:charts`.
- [ ] `npm run build:charts-server-v124` or current Charts release candidate gate.
- [ ] Actual browser QA at 320, 360, 375, 390, 430, 600, 700, 820, 1024, 1440; folded/unfolded Galaxy Z Fold; keyboard, touch, reduced-motion, dark/light.
- [ ] Explore -> Command -> Exchanges / Risk / Positions navigation and back handling on hydrated app.
- [ ] Authenticated owner/cross-owner and billing entitlement checks; existing real order safety unchanged.
- [ ] Rebase/merge conflict analysis against latest shared release branch and #913/#935/#939.
- [ ] Owner visual acceptance before any Render LABS production promotion.

## Next stages (separate scoped PRs)

**Stage 2 — Membership UX:** premium visitor / nonmember public landing and member-specific command routes based on exact authenticated server entitlement. Must preserve the recovered cockpit when membership/auth verification is unavailable; provide protective actions and avoid #938 regression.

**Stage 3 — Live Operator Terminal:** real source-bound price/chart, strategy state, connected account positions, funding/fees, source timestamps, decision explanation and status; no invented feeds or returns.

**Stage 4 — Risk / Exchange architecture:** account-specific mainnet spot/perpetuals, route to correct risk profile, compact controls, coherent mode labels; preserve server risk ceilings and live authorization.

**Stage 5 — Research product proof, demo, premium mobile polish and release:** substantive research evidence maps, verified performance measures when possible, limited free paper sandbox; full documented acceptance and QA, then owner-authorized production.

Never claim a configured bot or connected API key proves exchange execution; a pause/stop is not proof of closing positions. Nothing in this PR changes real-money behavior.
