# Chapter 30. Regimes, Stress Tests and the Fragility of a Beautiful Result

## A regime needs a measurable definition

“Bull market” and “risk-off” are common expressions. As scientific variables, however, they need explicit rules: which prices, volatility measures, liquidity metrics or macro series define them, at what time those inputs were available, and how often the labels update.

An analyst who assigns past regimes using a later, fully visible chart must not let those retrospective labels leak into earlier model decisions.

## What a doubled fee actually stresses

VETO Research Lab 009 reruns each frozen held-out strategy with **double the assumed one-way fee**, keeping the same selected training parameter.

This sensitivity check tests **transaction costs only**. It does not simulate liquidation cascades, missing counterparties, widening bid/ask spreads, custody failures, exchange outages, overnight gaps or funding shocks.

Calling it a complete market stress test would misrepresent its scope. A professional stress engine would need different datasets and mechanisms.

## Parameter changes can be diagnostic, not prophetic

If different training windows repeatedly select SMA 3, then 8, then 5, the unstable selections suggest dependence on historical samples. But the same parameter winning all folds does not prove it captures a permanent law of the market.

Both situations require examination across longer periods, markets and independently specified scenarios. Each additional comparison should be accounted for as another experiment.

## Twelve folds are not twelve independent discoveries

Adjacent rolling training windows overlap, and even non-overlapping test periods can share a market regime. Therefore success in twelve holdout periods cannot be naively converted into a probability of success or a significance level.

Statistical validation would need careful treatment of serial dependence, multiple tests, selection procedures and uncertainty [WHITE-2000] [BAILEY-2014].

## A research system must be allowed to say no

An evidence-led platform should be able to report:

**DATA NOT VERIFIED:** format passed checks but quote provenance and sampling cadence remain unconfirmed.

**MODEL FRAGILE:** results depend heavily on fee assumptions.

**OOS NOT SUPERIOR:** the selected model lagged the comparison.

**NOT VALIDATED:** available procedures do not yet support a claim of statistical advantage.

These are more defensible than inventing a BUY/SELL confidence percentage from retrospective success.

## Exercise

Explain why doubling fees does not simulate a liquidity crisis. What makes retrospective market-regime labels dangerous? Can overlapping training windows turn twelve test folds into independent statistical evidence?

## Conclusion

A stress test is most valuable when it exposes assumptions that could break. It does not convert an attractive historical curve into certainty about tomorrow.

**Sources:** [PARDO-WFA], [WHITE-2000], [BAILEY-2014], [CFA-RISK-MEASURES]. English draft; regime inference and venue execution are not implemented in this lab.
