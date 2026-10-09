# Chapter 24. Monte Carlo, VaR and Expected Shortfall: What the Average Hides

## One equity curve is only one possible path

A simulated strategy may end at +20% and still suffer large drawdowns along the way. Other sequences of outcomes, generated under the same *assumed* distribution, may look very different.

**Monte Carlo simulation** generates many paths of outcomes from a specified model to explore variability. CFA Institute identifies it as one of several tools for estimating market risk alongside parametric and historical approaches, each with limitations [CFA-RISK-MEASURES].

## The deliberately limited binary model

The VETO learning tool assumes independent rounds. On a win, a fixed fraction f of current equity earns **b×f**; on a loss, it loses **f**. A hypothetical per-round cost c is also deducted as a fraction of equity.

With f=5%, b=1 and cost c=0.1% of equity, the win multiplier is **1+0.05−0.001=1.049** and the loss multiplier is **1−0.05−0.001=0.949**.

This is not a model of BTC prices, real exchange leverage, notional-based trading fees, borrowing or stop-loss execution. Costs are deliberately defined as a proportion of *equity*, not position notional.

## Why the order of outcomes matters

When a fixed fraction of current wealth is risked every round, the multiplication of identical win and loss factors is commutative. Paths with the same numbers of wins and losses can have identical final equity even when the **order** of events differs.

The same paths can nonetheless have very different maximum drawdowns and different histories of crossing an initial-capital threshold. In real strategies with changing risk limits, withdrawals or nonlinear frictions, path order may affect final returns too.

## Reproducible randomness

The lab uses a specified pseudorandom **seed**. Identical inputs and seed reproduce identical simulated outcomes, which makes calculations testable.

But deterministic reproducibility does not make the assumed win rate empirically valid. With only 400 paths, a single path contributes 0.25 percentage points to reported frequencies. Very rare events may simply not appear.

## VaR and expected shortfall in this lab

Define terminal loss in percentage of starting equity:

**L = 100 × (1 − FinalEquity / InitialEquity).**

A **95% Value at Risk** estimate is the **95th percentile of L** in the simulated terminal distribution. Negative L means gain; a negative VaR is possible in a uniformly profitable model, and should not be mistaken for “negative risk.”

**Expected Shortfall at 95%** summarises average terminal loss in the worst 5% of simulated paths. In an equally weighted sample of 400 paths, the mean of the 20 largest losses is a straightforward empirical tail estimate. Both statistics reflect model assumptions and omit unseen shocks.

CFA Institute stresses that VaR and ES are useful for risk analysis but are not complete descriptions of all risks [CFA-RISK-MEASURES].

## Crossing a loss threshold is a different measure

We also calculate the fraction of paths that **at any moment** fall at or below 50% of the original capital. This is distinct from ending the horizon below that threshold and from a drawdown of 50% measured relative to a changing peak.

For example, 12 simulated hits among 400 paths would represent **3% modelled hit frequency**, not a 3% probability of legal bankruptcy or real-world account liquidation.

## Sensitivity matters more than one precise output

Changing an assumed win rate from 55% to 45%, changing stake size or increasing fees may radically change the distribution. A single elegant risk number without explaining its dependence on uncertain inputs is dangerous.

Kelly's formula likewise presumes a known distribution. The learning tool may show a theoretical Kelly fraction but must never convert it automatically into a recommended real stake or leveraged position.

## Exercise

Compute the win and loss multipliers above. Explain why maximum drawdown, terminal VaR and threshold-hit frequency describe different risks. Why does a reproducible seed not turn synthetic data into real trading evidence?

## Conclusion

Monte Carlo is most useful for revealing what can go wrong under a chosen model, not for dressing unverified assumptions as personal risk forecasts.

**Sources:** [CFA-RISK-MEASURES], [CFA-PORTFOLIO-MATH], [KELLY-1956], [SEC-MARGIN-ACCOUNT]. English research draft; professional review pending.
