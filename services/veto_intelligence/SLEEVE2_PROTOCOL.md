# Sleeve 2 stability check · frozen protocol 1

Base commit `fde08024b4649df8c57f68e2258f738d7635ccae`. Research only, `execution_authorized: false`. Freeze these choices before loading the two additional windows. Do not adjust the rule in response to either result.

## Problem and attribution

January–May and July–November 2026 were already seen. Reconcile the second window's +10.897% fixed maker simulation with its −5.133% flat-start walk-forward. Align the date ranges first. Compare the fixed candidate with the selected candidates on the same test hours and separate the restart effect. Report price P&L, funding, fees, slippage, turnover and veto/re-entry frequency. Preserve all existing HELIX and SENTINEL thresholds.

## One candidate

Keep D02B 50/50, leverage 1, DVOL target 55, RV gate off and deadband 0.030. Keep the published 48/96-hour clocks, 176-hour warm-up, 100,000 USDT starting equity, charge both entry and exit, pay funding on carried units and use the existing execution delay. Compare the original replay with one intervention. Following a sizing veto, prohibit additions, reopenings or reversals until the next scheduled 48-hour review. Permit only independently reviewed reductions during the lock. If evidence is unavailable or a hard stop applies, go to cash. A scheduled review never bypasses a veto. Keep the original policy as default. No tuning or live authorization.

## Independent checks

- Retrospective stress window from 2024-09-01 00:00 through 2024-11-30 23:00 UTC. This predates the reference development panel. Use the same cohort, only verifiable closed hours and settlement records. A later chosen universe creates survivorship risk. The result cannot establish prospective independence.
- Short post-archive check from 2026-12-25 00:00 through 2026-12-27 16:00 UTC. This starts after the archived December 24 cutoff. It is a smoke test, too short to validate a 96-hour book. Warm-up observations may precede a test, but positions and equity start fresh.
- Both windows are disjoint from the PR 1085 scored windows. Keep the same clock model and all costs. Use maker, taker and doubled taker costs. Incomplete coverage blocks the affected evaluation. Do not replace a failed window. No substitutions for missing observations.

## Decision

Use paired comparisons on identical data. For a further shadow trial, require all of the following in the 2024 stress window for both standard fee scenarios. Turnover decreases, net return is positive and no worse than baseline, and maximum drawdown does not increase. Require positive candidate net under doubled taker costs and zero lock breaches. Report failed checks. Failure rejects the intervention. Success would justify only further research. Neither window qualifies for deployment. The first untouched forward window reserved here is 2027-01-01 through 2027-03-25 UTC, using actual receipts and no parameter changes.
