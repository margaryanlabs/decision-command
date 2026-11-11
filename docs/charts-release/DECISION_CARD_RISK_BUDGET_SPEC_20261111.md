# Next slice: Decision Card, Challenge and Risk Budget

Status: **PLANNED**. This is an implementation and acceptance specification,
not a deployed feature. P0 hosted CI remains blocked. No new decision service,
execution endpoint, Memory store or risk calculator is justified by this review.

## Existing mechanisms and the remaining gap

| Existing mechanism | Reuse | Missing product connection |
| --- | --- | --- |
| `buildVetoNow` / AutoCharts / Market Structure | Closed-bar direction, confirmed scenario boundaries, source object IDs and exact slice | One concise explanation of the primary and competing hypothesis |
| `buildVetoResearchPassport` V72 | Freshness, instrument, live/replay, observed flow/L2 checks; always `tradeAuthorized:false` | Structured challenge findings, including absent evidence |
| V70 Lens / V71 Liquidity / V56 Evidence Chain | Source reasons, liquidity freshness and contradictions | Evidence links in the same existing Decision view |
| V118 Proof Desk / Strategy Passport 1.1 | Recomputed historical evidence and explicit admission blockers | Contextual link to the existing Account → Lab research view |
| `tradeRiskBudgetPreview` | Long/Short linear stop sizing, cost assumption, notional cap | Explicit fee/slippage/funding input adapter and a user form |
| `publicPortfolioRiskPreview` | Caller-supplied positions, stop/cost sum and asset concentration | Explicit current-portfolio input, or `UNKNOWN` when absent |
| `planPaperEntry` | Existing Long/1x Paper policy only | Server admission for a new isolated experiment; no generic Short/leverage substitution |

The new code should be a typed read-only projection plus a form adapter. These
existing functions already perform the underlying analysis/math. Their bounds
and refusal conditions must remain intact. Do not wire a card or calculator to
`veto_chart_paper_control`, a worker, order placement or an AI completion.

## Placement and contract

Use the existing `view === "decision"` disclosure in `VetoLiveMarketStrip`.
Keep the chart's first screen, existing navigation, brand tokens and logo.
Show context, one main hypothesis, one alternative, invalidation, freshness,
WAIT/VETO reason and the condition that would change the decision. Evidence,
assumptions and research statistics belong in native expandable details.

Inputs: exact symbol/venue/interval/slice key; `VetoNowSnapshot`; the **actual**
V72 input and recomputed passport; observed pulse/L2 with timestamps; optional
verified higher-timeframe context, volatility and spread measurements. Absent
measurements are `UNKNOWN`. Never infer a higher timeframe from the lower one,
or use a caller-supplied `SUPPORTED` flag or AI score as evidence.

Output version must bind the source slice, projection policy version and
observation time. Required fields:

- `marketContext`, `primaryHypothesis`, `alternativeHypothesis`;
- `support[]`, `contradictions[]`, `missingEvidence[]`, each with source/time;
- `invalidation` with a confirmed source object, or explicit `UNKNOWN`;
- `dataQuality`, `freshness`, `riskContext`, `changeConditions[]`;
- `challengeStatus`, `displayAction`, `waitOrVetoReasons[]`;
- `authorizesTrade:false`, `execution:"DISABLED"`.

Scenario trigger is **not automatically a Stop Loss or invalidation**. If the
existing scenario contract does not supply an opposing, verified invalidation,
display `UNKNOWN`; do not invent a nearby price. Relative performance belongs
to a historical experiment, not the current market hypothesis.

## Challenge policy

Evaluate real source/risk conditions with this precedence:

| Finding | Review | Display |
| --- | --- | --- |
| Explicit kill switch/risk veto, corrupted identity, unclosed decision candle, or stale critical source | VETO | VETO / NO TRADE |
| Missing critical inputs, absent required higher timeframe, unverified invalidation or cost/risk budget | INSUFFICIENT_EVIDENCE | WAIT with missing reasons |
| Verified higher-timeframe conflict, adverse flow/book contradiction or independently verified disagreement | CONTESTED | WAIT with both observations |
| Every required challenge has current compatible evidence and no veto | SUPPORTED | Supported **hypothesis**, still no execution authority |

Keep `challengeStatus` separate from strategy qualification and Paper admission.
The policy must define which checks are required for a particular hypothesis.
It cannot silently turn an optional/missing check into PASS. Retrospective
replay may show historical context but cannot publish a fresh live decision.
No fixed percentage confidence or LLM voting is needed.

## Risk form adapter

Required user inputs: virtual equity, direction, proposed entry and stop,
risk percentage, exposure/leverage ceiling, per-side fee and slippage, funding
mode/rate and holding assumption where applicable. No prefilled risk price is
presented as a recommendation. Asset and linear contract scope must be explicit.

1. Reject empty, non-finite, non-positive, unsupported contract or
   direction-inconsistent entry/stop inputs. Zero costs require an explicit
   user assumption; missing costs are unknown, never free execution.
2. Convert the declared round-trip cost and funding assumptions into the
   existing calculator's total notional-cost percentage. Account for the
   exit notional at the stop when converting per-side fees/slippage. An
   inverse contract or missing holding/funding assumption blocks this adapter.
3. Call `tradeRiskBudgetPreview` with the resulting percentage and exposure
   cap. Its output rounds to cents: the adapter must round a safe quantity/
   notional down and independently recheck the modeled dollar risk. Do not
   let rounding increase risk beyond the user's budget.
4. Show quantity/notional ceiling, modeled stop loss, each cost, total
   estimated loss, assumed margin/exposure cap, and assumption labels.
5. Reuse `publicPortfolioRiskPreview` only for explicitly supplied holdings.
   No portfolio input means `CONCENTRATION_UNKNOWN`, not diversified/PASS.
   This module does not establish correlation, liquidity or liquidation risk.
6. Explain that a stop is not a guaranteed fill and gaps/funding/venue rules
   can exceed the estimate. Sizing never approves a trade or a Paper run.

Risk math stays usable as a clearly labeled hypothetical calculator when live
sources are absent; the **market decision** remains withheld. A successful
calculation cannot clear a Challenge veto or Strategy Proof Gate.

## Acceptance before implementation can be called TESTED

- Deterministic tests for every challenge status, absent/unclosed/stale/wrong
  venue and contradictory sources; same-slice source links; replay withheld.
- Negative tests for forged scores/admission flags, malformed numbers, wrong
  stop side, missing fee/slippage/funding and unsupported inverse instruments.
- Reconcile modeled risk after rounding for both Long and Short. More costs
  must not increase the admissible position under the same budget/cap.
- Portfolio absence stays unknown; concentration uses actual supplied assets.
- Browser journey through the existing Decision disclosure, then Account →
  Lab; invalid input visibly refuses calculation and no control calls execution.
- Chromium 360/390/540/768/1440 widths, keyboard/touch, no overflow or chart
  viewport reset; physical Android remains a separate verification.
- No SSR/Auth/Memory changes before explicit V124 handoff. Future
  Decision → Paper → Outcome needs a frozen trial ID, a separate balance,
  server authorization and actual executions/outcomes; absent events UNKNOWN.

This review has not implemented the card, challenge projection or risk form.
They should ship in their own reviewed commit/PR after release recovery.
