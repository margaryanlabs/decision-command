# HELIX Q044A — Adaptive Crisis Intelligence / research only

Parent: PR #965, bdc9fbefbb09de691ff492bbbf5303459d9c5f4a.
Related: SENTINEL #1061 (LVI/PDI and systemic readiness); CORE #1019/#1020 (availability and outcome coverage).
The Dec 3–5 event is already known and is a development case, NOT an independent holdout.

Q044A adds only a descriptive cross-feature context: four-hour futures price change versus base-unit open-interest change and the last available settled funding observation. A one-hour lag is assumed for historical source availability; no original receipt proves it. A negative price change and positive OI change request review; positive funding adds context, not evidence of liquidation or long inventory. All outputs deny alpha, paper and live authorization. No score, trading direction, position sizing or runtime activation.

Replay: 60 hourly cutoffs, 29 downside crowding review, 31 no pattern. First review at 2026-12-03 00:00 UTC with four-hour price -0.3462%, OI +0.6129%, positive settled funding. This does not establish forecasting skill; weak sign changes also trigger review. No P&L calculation. The review is not an executable entry.

Run locally: node research/helix/q044a/crisis-context.test.mjs. Inspect receipt.json for normalized input and every cutoff. Sixteen checks were executed against GitHub readback in a JS isolate; native Node and full CI not executed here.

Next gates:
1. Bind the diagnostic to authenticated SENTINEL/CORE point-in-time archive receipts, do not invent a second systemic score.
2. Freeze candidate rules on development data, use disjoint normal and stressed holdout periods; measure alert burden, missed events and lead times versus always-quiet and price-only comparators.
3. Compare original HELIX vs research-only early-regime candidate, preserving 0.25% risk cap, 25% gross exposure cap and all stale-book, cost and execution gates; report signed net P&L, drawdown and coverage.
4. Require independently observed historical book or explicitly segregated hypothetical execution. No automatic live authorization. No runtime or production modification until exact-SHA QA and separate approval.
