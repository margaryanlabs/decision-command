# HELIX Private V241 — Membership-Aware Customer Journey
Date: 2026-11-23
Status: Draft Stage 2 — code only; NOT production.
Dependency: Draft PR #940 (`ux/helix-private-premium-experience-v240-20261123`) at `c59de89954002d96186ee0436235ae403ceb139e`.
Current V241 stack: `ux/helix-member-journey-v241-20261123`.

## Critical compatibility decision
Owner previously rejected the mandatory HELIX Explorer that displaced the historical Command Center (#938). **Do not restore that failure.** V241 personalizes calls to action and gives subscribed users a guided path, while keeping the original cockpit directly reachable on `/helix-private` in every presentation state. Existing server-side trade permissions, not this UI, remain authoritative.

## Stage 2 delivered
- `VetoHelixMemberJourney` is the shared presentation component in three placements: premium masthead, Discover HELIX, and Live Overview.
- Exactly one `HelixMembershipProvider` mounts per HELIX route; all CTA surfaces share the same account-specific status.
- The existing `/api/helix-access` server read receives the Supabase consumer session bearer token. Response integrity is checked against `HELIX_OWNER_SERVER_ACCESS`, `helixGranted:boolean`, and `liveOrderAuthorized:false`; unrecognized data and network errors never become member grants.
- State handling: `checking`, `visitor`, `nonmember`, `member`, `unavailable`. Refreshes/logout/account switches clear stale claims; retry can reinitialize consumer auth and membership checks.
- **Guest:** explains research and points to HELIX terms / account sign-in. No fabricated activation.
- **Nonmember:** no confirmed HELIX grant; membership link and public research access remain.
- **Member:** confirmed HELIX grant shows Command Center entry and three contextual links: Exchange Hub → Risk Controls → Positions; existing trade permissions and consent continue.
- **Unavailable:** says status cannot be checked, links to account safety, supports refresh, and never implies orders can run.
- Styles remain entirely scoped to HELIX Obsidian / Graphite / VETO Burgundy; mobile stack adapts at 800px/620px.

## Explicit non-goals / safety
- This is an **informational UI adaptation**, not a new paid entitlement gate. It does not send `POST` requests, place or cancel orders, add credentials, or change billing/subscription.
- A HELIX pilot server grant may be valid without billing; copy therefore says **access confirmed**, not **paid subscription confirmed**.
- A positive owner access verdict is never equal to account-specific live-order approval.
- When membership is unavailable, UI remains open to protective account and exchange access; owner-scoped live endpoints continue to enforce their own rules.
- Research-scale 674,802,060 remains a dated earlier reported VETO count from existing components, **not** verified current HELIX live data.
- Do not add a marketing page as compulsory first route. Discovery remains opt-in at `?view=explore`.

## Traceability
| Requirement | Source/PR lineage | Implementation | Verified state |
| --- | --- | --- | --- |
| Preserve restored HELIX Command Center | #938; #940 | `src/routes/helix-private.tsx` preserves `VetoLiveWorkspace`, `RiskMandate`, Paper ledger and exchange routes | Source anchors inspected |
| Membership source-of-truth | Existing `api.helix-access.ts`, #915 historical approach | `veto-helix-member-journey-v241.tsx` bearer GET, strict response | Source checks; runtime QA pending |
| No multi-request competition per view | V241 | Shared provider and single identity + endpoint request | Source check; browser QA pending |
| Subscriber onboarding | Owner UX brief | Contextual Exchange/Risk/Positions links | Link destinations inspected |
| Guest marketing | Owner UX brief | Public explanation + membership CTA | Source check |
| Auth errors and key rotation | Security contract | Owner/token equality, error state, reinitialize retry | Source check; authenticated QA pending |
| Mobile/Fold premium UX | Owner visual standards | Scoped responsive CSS | Source check; physical QA pending |

## Release gate
1. `npm run test:helix` — V240 and V241 both included; no assertion-only success claimed.
2. `npm run typecheck` and `npm run typecheck:charts`; Nitro SSR production build.
3. Browser sign-out → guest, sign-in nonmember, sign-in member, token refresh, member→different owner, member→sign-out, network 503 and retry.
4. No rendering leak of account-specific private data under stale or changing user identity; server endpoints remain restricted.
5. Viewports 320 / 360 / 375 / 390 / 430 / 600 / 700 / 820 / 1024 / 1440; actual Fold narrow/open, touch, keyboard, screenreader and contrast.
6. Reconcile active #940, #939, #913 and latest release SHA before staging and production.
7. Render LABS deployment ONLY after QA and explicit release authorization. No domain switch, order bypass or merchant activation in V241.

## Stage 3
Real HELIX operator terminal: source-bound chart and market/time selection, working live positions and orders, execution receipts, fees/funding, evidence-linked LONG/SHORT/WAIT, reconnect/freshness, and honest unsupported-state UX. No synthetic PnL and no live release without separate trade authorization.
