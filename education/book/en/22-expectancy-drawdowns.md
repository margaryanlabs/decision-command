# Chapter 22. The Mathematics of Survival: Expectancy, Variance and Drawdowns

## A positive average does not guarantee survival

Consider a hypothetical binary result: a gain of +2 risk units with probability 40%, and a loss of −1 risk unit with probability 60%. Its expectation is **0.4 × 2 − 0.6 × 1 = +0.2 risk units** before costs.

A positive expectation is a property of the *assumed distribution*, not the outcome of the next trade. Losing streaks and large capital drawdowns remain possible. CFA Institute teaches expected value, variance and standard deviation as different properties of portfolio returns [CFA-PORTFOLIO-MATH].

## Variance measures the dispersion in this model

For outcomes +2 and −1 with mean +0.2, the variance is:

**Var(X) = 0.4 × (2−0.2)² + 0.6 × (−1−0.2)² = 2.16.**

The standard deviation is **√2.16 ≈ 1.4697 risk units**. These figures do not capture market jumps, counterparty default, correlated losses or the inadequacy of the assumed distribution.

## Why arithmetic averaging is misleading

A gain of 50% followed by a loss of 50% does not produce a break-even result:

**100 × 1.5 × 0.5 = 75**, a **25% loss**.

A 50% drawdown requires a **100% gain** merely to return to the previous level. More generally, recovering from loss fraction d (0≤d<1) requires **d/(1−d)** relative gain. A 60% loss requires a 150% gain to recover.

This follows from multiplicative compounding. Historical profit percentage alone cannot describe the difficulty of recovering from large losses.

## What maximum drawdown actually measures

The drawdown at time t, from previously observed peak equity, is:

**DD_t = 1 − Equity_t / max(Equity_0,…,Equity_t).**

Maximum drawdown is the largest such percentage along a particular path. Two simulations can have the same final wealth and different maximum drawdown.

A drawdown of 50% from the historical peak is **not the same event** as equity falling to 50% of initial capital.

## A losing streak is not necessarily an anomaly

If each loss is independent and has probability 0.6, the chance of ten losses in a **specific predetermined block** is 0.6¹⁰ ≈ **0.6047%**. The chance of *some* ten-loss streak across a much longer record is different. The independence assumption may fail in stressed markets.

A historic maximum losing streak does not cap what can happen in the future.

## Costs reduce any hypothetical edge

If each event incurs a toy fee of 0.05 risk units, the +0.2 expected result falls to **+0.15**. Real commissions, market impact, spreads and financing depend on venue, position size and conditions; the toy number is not an exchange fee quotation.

## Define “ruin” before modelling it

Ruin may mean legal inability to pay debts, broker liquidation, or hitting a deliberately chosen drawdown threshold. They are not interchangeable. In our Risk Lab, the event is deliberately **equity at or below 50% of initial capital at least once within a finite simulated horizon**.

The fraction of synthetic paths reaching that threshold is a model frequency, not an individual investor's probability of bankruptcy.

## Exercise

Calculate the variance above, the recovery gain after a 60% loss, and why a fixed ten-loss block probability differs from the probability of encountering such a streak somewhere in a long sequence.

## Conclusion

The key question is not only average return but which paths, losses and errors a capital base can withstand.

**Sources:** [CFA-PORTFOLIO-MATH], [CFA-RISK-MEASURES]. English adaptation of the longer Russian draft; not investment advice.
