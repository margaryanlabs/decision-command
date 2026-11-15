# VETO Charts V196 — Decision Proof Readout (DRAFT / NO DEPLOY)

Base: `integration/veto-charts-v177-work-research-paper-20261114` at `8a2b6cb5b689013b6e6fafe3c1849a30768e28b6`.
PR scope is independent of V194 (#831), V195 (#832), V193 Exchange Command, HELIX Private and the V168–V176 Decision Research stream.

## Product requirement

The 64-second Android video review showed WAIT/NO TRADE repeatedly, but a user could not easily distinguish: current candle context, a conditional setup, future price confirmation, or actual risk/execution admission. The new V196 UI explains the independent stages without inventing alpha or trade permissions.

## Changes made

- `src/domain/veto-charts-v196-decision-readout.ts`: pure, source-bound mapper over the existing V125 decision surface. Exactly 4 checks; no strategy calculations or order logic.
- Current closed-bar context: structural validation only (NOT live quote freshness).
- Conditional level: recognized only with a positive finite trigger and correct future-consecutive-close confirmation rule.
- Confirmation: explicitly prospective; current HUD cannot certify future closes.
- Trade authority: always NOT ASSESSED, `admitsTrade:false`. No risk firewall approval; no orders.
- `VetoChartsV137DecisionHud`: show clear reasons and check state, candidate invalidation distinct from stop-loss, accessible checklist and close control; preserve original on-chart scenario button, independent Paper review and V138 Risk Budget.
- Responsive bottom sheet when intentionally expanded at phone widths; close with button or Escape, respect safe-area and reduced motion.
- Existing V125 Decision Surface remains unchanged; original research source is retained.

## No false promises

This is an explanatory research UI only. It does not implement validated multi-timeframe gates, live liquidity, slippage/risk authorization, trade performance, Decision ID linking, real-money exchange connectivity or a new chart data source. A READY structural snapshot does not imply an up-to-date live quote, and no `Conditional` is trade permission.

## Validation gates

1. `node --experimental-strip-types --test tests/veto-charts-v196-decision-readout.test.mjs`
2. `npm run typecheck:charts`; relevant Charts test suite; production build.
3. Chrome Android small screens 320, 360, 390 and 430 px, Galaxy Fold folded and unfolded, 200% zoom, dark/light themes, keyboard Escape and focus return, screen reader semantics.
4. Verify withheld replay, historical pan, incomplete source, absent scenario, missing/NaN/zero trigger and valid conditional level.
5. Check V194 and V195 diffs for overlap, integrate only after revised full test evidence. No merge, no production, no SQL, no billing, no live orders.

## Rollback

Revert V196 commits or remove V196 import/checklist from V137. Never force-push or reset the integration branch.
