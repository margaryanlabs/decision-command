# Chapter 23. Position Size and the Cost of Excess Confidence

## One sequence, very different capital outcomes

In a simplified binary **stake** model, each round risks fraction f of current equity. A win returns the stake plus an additional amount b times that stake; a loss forfeits the stake. A 1:1 payout means multipliers of **1+f on a win** and **1−f on a loss**, before expenses.

Start with 100 units and experience four losses:

At a 2% stake: **100×0.98⁴ ≈ 92.24**.

At a 10% stake: **100×0.9⁴ = 65.61**.

At a 25% stake: **100×0.75⁴ ≈ 31.64**.

The underlying outcomes are identical, yet the capital damage is not. This is **not a live Bitcoin position-sizing formula**; an exchange position, margin and potential loss are different quantities.

## Kelly's criterion is conditional mathematics

John L. Kelly's 1956 paper developed an information-theoretic framework related to maximising long-run logarithmic growth under stated probability and payoff assumptions [KELLY-1956].

For independent binary bets with a known win probability p, full loss of the fraction wagered on a losing round and a net winning payoff b times the wager, the idealised fraction is:

**f* = [p×b − (1−p)] / b.**

At p=0.55 and b=1, **f*=0.10**, or 10% of the model's current equity. At p=0.49 and b=1, the unconstrained expression is **−0.02**, indicating no positive stake in that one-sided binary game.

The 55% probability is an *assumption*, not a calibrated prediction about crypto. A small error in estimated p can eliminate the apparent advantage.

## Why full Kelly is not necessarily prudent

Kelly targets logarithmic growth with a specified distribution. It does **not** minimise the maximum drawdown and does not account for a person's obligations, risk tolerance, taxation, correlation, exchange outages or unmodelled tail events.

Half-Kelly is also not a universal safe rule. Half of an incorrect estimate is still based on an incorrect estimate.

## A “ruin probability” requires a definition

The laboratory's event is crossing 50% of *initial* capital at least once over N rounds. A simulation estimating how often that occurs is not evaluating legal insolvency, borrowing conditions or exchange liquidation.

Changing the assumed probability of winning, the stake fraction, the number of rounds or the independence assumption changes that model frequency.

## Correlation and leverage matter

Several strategies may lose together if they share market exposure. The CFA Institute discusses covariance and correlation in portfolio-risk calculations [CFA-PORTFOLIO-MATH].

Meanwhile, some real margin products can incur losses exceeding the initial investment. The SEC explicitly cautions that margin borrowing may trigger additional collateral demands or forced sales [SEC-MARGIN-ACCOUNT].

Our limited binary game intentionally cannot reproduce those mechanisms.

## Exercise

Compute four-loss outcomes for f=2%, 10% and 25%. Compute Kelly's expression for p=0.55 and p=0.49 with b=1. Explain why neither calculation sets safe leverage or a liquidation level on a real trading venue.

## Conclusion

An estimated mathematical optimum under uncertain assumptions is not a recommendation for sizing real positions.

**Sources:** [KELLY-1956], [CFA-PORTFOLIO-MATH], [SEC-MARGIN-ACCOUNT]. Editorial draft.
