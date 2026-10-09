# Chapter 21. Where Does a Real Edge Live? Evidence Beyond a Backtest

## Being able to be wrong is part of the method

An algorithm reporting a “92% chance of success” must explain what event it predicts, over which horizon, using which data, and whether its probabilities were calibrated on untouched observations.

A number with decimal places does not automatically measure uncertainty correctly.

**Edge** is a proposed advantage relative to a meaningful baseline under a defined execution and risk process. It has to survive costs, changing regimes and honest attempts to refute the hypothesis.

## Winning percentage is not expected value

Consider a hypothetical strategy with a 40% win probability, average gain of $200 on a winner and average loss of $100 on a loser.

**Expected value = 0.40 × 200 − 0.60 × 100 = +$20 per trade**, before additional costs.

Another strategy wins 70% of the time with an average gain of $40 but loses $120 on a losing trade.

**Expected value = 0.70 × 40 − 0.30 × 120 = −$8 per trade.**

A higher win rate can still produce a negative expected outcome. In real datasets both probabilities and average outcomes are estimates with uncertainty.

## A controlled parameter experiment

The VETO Strategy Lab uses wholly **synthetic** prices. It considers only three short moving-average windows: 3, 5 and 8 bars.

Candidate performance is compared on an earlier training segment, after hypothetical transaction costs. One window is then selected **without consulting** the subsequent evaluation period. That chosen window is used unchanged on a separate, later holdout. A buy-and-hold baseline is reported over matched spans.

This lab is an educational arithmetic illustration, not an institutional backtest or financial forecasting product. It does not model realistic order submission, bid/ask market depth, exchange interruptions or path-dependent margin.

## Data delay matters

The lab deliberately uses only closing observations **prior to** the holding interval to produce a trading signal. A one-bar delay separates the last signal input and the start of the modelled investment interval.

Even so, its assumption that exposure is obtained at an exact hypothetical closing price remains optimistic compared with actual trading. A working live execution model would need timestamped quotes and realistic next-order pricing.

## Why the best training rule can disappoint

The selected training window may perform poorly in the holdout, even though the training curve is impressive. This can be caused by chance, transaction friction, regime change or an unstable relationship.

Research on backtest overfitting and multiple selection describes these problems [BAILEY-2014] [WHITE-2000]. One successful holdout is still not proof of future profitability; further pre-specified forward validation is necessary.

## A professional decision framework

Separate four layers:

**Observation:** price, volume, volatility or other measurement.

**Hypothesis:** a specific relationship to investigate.

**Validation:** test with fixed rules, costs, holdouts and appropriate uncertainty.

**Decision:** whether acting on evidence is justified by constraints and a risk budget.

If data are stale, results fail out-of-sample checks or performance depends on tiny fee assumptions, **WAIT / insufficient evidence** may be the best truthful conclusion.

## Exercise

Compute the expected values of the two hypothetical strategies. Explain why an impressive training result need not beat buy-and-hold on an untouched later period. Describe how you would record the number of parameters already tried.

## Conclusion

An indicator is not an edge. Neither is an attractive chart. A defensible advantage is a falsifiable, cost-aware hypothesis whose failures remain visible.

**Sources:** [BAILEY-2014], [STW-1999], [WHITE-2000], [PARDO-WFA]. Editorial draft, not a recommendation to trade.
