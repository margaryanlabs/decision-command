# HELIX Private V243 — Live Risk & Exchange Command / Stage 4
Date: 2026-11-23
Status: Draft implementation, NOT production
Dependency: stacked on Draft PR #942 (V242) at commit `34483dbe3355e5b311ef7a3dbcad13fb2d31fd50`.
Branch: `feat/helix-live-risk-exchange-v243-20261123`.

## Owner acceptance intent
A premium professional $149/mo HELIX operator view, not a developer admin page. Live is the primary product. Provide a coherent venue/account → Spot/Futures → server-recorded risk terms → strategy release → verified actual execution workflow. Preserve the Exchange Hub, trading APIs, Risk Firewall, emergency halt, ledger and prior restored cockpit. Never substitute a Paper-only illustrated mandate for the Live configuration.

## Verified discovery
- `src/routes/helix-private.tsx` already correctly directs **Live Risk** into `VetoLiveBotControls` and **Paper Risk** into `VetoHelixRiskMandate`.
- The Paper mandate stores `DRAFT` rows in `vc_helix_paper_risk_drafts` with `server_enforced:false`. Its Balanced/Capital Guard/Dynamic profiles and virtual capital illustration are not Live run risk permissions.
- The Live operator already uses existing owner-scoped `GET /api/charts-live`, `?view=bots`, `?view=futures-ledger`, account/venue selection, market, BotForm configuration, strategy release and explicit real-order consent.
- `VetoLiveBotControls` has pause, stop, emergency, verification and reconciliation actions through the existing authenticated API. These actions must not disappear behind premium styling.
- `VetoHelixVenues` uses the same authenticated shared Exchange Hub component as Account; it must not be replaced with static fake exchange status cards.

## Code delivered
1. `src/components/charts/veto-helix-operator-v243.tsx`: **Live Operator Passport** placed directly under the existing authenticated account + Spot/Futures selector in HELIX. It displays the selected actual account (venue, shortened ID), actual server record state, market and actual configured HELIX strategy. Saved configuration amounts are read from the existing `Run`: capital, max notional, per-trade risk, daily loss, drawdown, leverage. Missing/invalid amounts show an em dash, never zero or estimated balances.
2. `src/domain/veto-helix-operator-v243.ts`: pure account+market+HELIX strategy matching and honest USDT limit rendering; rejects mismatched account/market and malformed numeric strings. No localStorage entitlement, API POST or instrument substitution.
3. `src/components/charts/veto-live-bot-controls.tsx`: reuses existing owner-scoped data to render the passport. HELIX-only mandate form may be folded on the main command surface; **real pause, stop, emergency, permission checks, strategy release, start and reconciliation remain outside the collapsed editor**. The Live Risk page passes `focusRisk` to open the actual trade mandate editor. VETO Bots / Account non-HELIX form remains unchanged via `:editor` branch.
4. `src/components/charts/veto-helix-operator-v243.tsx`: exchange onboarding provides transparent **Connect → Verify → Configure** sequence and links to the existing Live Risk route; no fake API connectivity statuses or claimed readiness.
5. `src/components/charts/veto-execution-workspace.tsx`: renders guide above the already existing lazy loaded SharedExchangeHub.
6. `src/components/charts/veto-helix-operator-v243.css`: self-contained premium Obsidian (#0A0A0C family), graphite, neutral text, restrained VETO Burgundy (#681A2B) styles; mobile/fold-responsive layouts, accessible focus and reduced-motion support.
7. `tests/veto-helix-live-operator-v243.test.mjs`: run/account mismatch guard, numeric-limit contract, source-bound UI, Live actions preserved, paper-vs-live separation, exchange support, scoped CSS; registered with canonical `npm run test:helix`.

## Preservation and safety
- The passport is an account-scoped **readout**, not a new trade execution authorization, margin calculation, actual PnL, balance or guaranteed execution.
- A connected account, available host, running strategy record or server-stored mandate does **not** prove the exchange has filled any order. Existing order audit still lives in Futures ledger / Exchange Hub.
- The per-account server still verifies the account, venue, release, risk and explicit consent on each real action.
- **Emergency and pause are not synonymous with flattening existing market positions.** This is stated prominently in the passport.
- The account identifiers are truncated for UI but data remains owner-scoped by existing auth.
- Paper profile UI remains isolated; do not silently map three preset percentages to real leverage or live exposure.
- No changes to Supabase, account source credentials, execution gateway, data license flags, membership authorization, billing, real-order API or Render.
- V243 does not expand actual orderable instruments, add exchange venues, create a new strategy, activate trading or change a risk ceiling.

## Acceptance gates before release
- [ ] `npm run test:helix` including V240–V243.
- [ ] Complete TypeScript application/build, `npm run typecheck` and Charts server build. No compile success has been claimed yet.
- [ ] Browser authenticated owner A/B isolation and sign-out during request; no stale account / risk readout.
- [ ] Approved, pending, revoked and unavailable connection states; account switch and spot/futures switch.
- [ ] Saved HELIX configuration / no config / other strategy owned by VETO Bots; server host unavailable; strategy release missing; rejected permission.
- [ ] Confirm emergency stop, pause and stop always visible and present the correct server outcome even when mandate form is folded.
- [ ] UI never says live fills, funded account balance or generated PnL unless a separate confirmed exchange record exists.
- [ ] Market Timeframes and Research chart from V242 must not be confused with account-trade symbol or executable market until proven explicitly matched.
- [ ] 320/360/375/390/430/600/700/820/1024/1440 and actual Samsung Fold orientations; RU/EN, keyboard, touch, screen reader, contrast.
- [ ] Reconcile stacked #940, #941, #942 and concurrent Global/Exchange PRs; do not merge over newer production work.
- [ ] Isolated Render LABS QA with owner acceptance and explicit authorized production deployment.

## Remaining after V243
An end-to-end professional terminal requires consolidated real positions and executions, order-level risk explanations, funding/fees and real strategy decisions bound to the same selected account/instrument as the public-market chart, with verified freshness. V243 is **Stage 4 operator experience**, not evidence of completed end-to-end live execution QA or of superior trading performance.
