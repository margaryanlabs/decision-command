# Chapter 03. When Profit Is Just Luck

## The trap of ten trades

A newcomer wins seven of ten trades and concludes they have discovered a profitable strategy. But ten observations cannot establish a durable edge.

Under an **illustrative** model of ten independent 50/50 outcomes, the probability of seven or more wins is (120 + 45 + 10 + 1)/1024 = 17.19%. That is not remotely impossible under pure chance. Real trades are not necessarily independent, and their probabilities change with market conditions.

## The equation that matters

Let p be the win probability, W the average gain, L the average loss, and C the cost per trade. A simplified expectancy is:

E = p × W − (1 − p) × L − C.

If p = 0.60, W = $1, L = $2 and C = $0.10, then E = $0.60 − $0.80 − $0.10 = **−$0.30 per trade**.

If p = 0.40, W = $3, L = $1 and C = $0.10, then E = $1.20 − $0.60 − $0.10 = **+$0.50 per trade**.

These are arithmetic examples, not real VETO model outcomes. A high win rate can lose money; a relatively low win rate can be viable when payoff sizes differ.

## What historical results cannot tell you

The true p is rarely known. We estimate it from data, which may contain selection effects, bad timestamps, omitted fees and overfitting.

Suppose you test a thousand indicator settings and show only the one with the highest past profit. The best-performing setting is likely to benefit from selection luck. You need pre-specified testing, untouched out-of-sample data, sensitivity checks and realistic execution costs.

A model that correctly predicts up or down 60% of the time can still lose money if its bad calls are disproportionately expensive. Accuracy is not a substitute for an economic payoff distribution.

## Process and outcome must be separated

A carefully sized trade based on a documented hypothesis can lose. A reckless all-in gamble can win. Neither outcome by itself tells you which decision was sound before the result appeared.

Before a trade, document the hypothesis, invalidation conditions, allowable downside, costs and alternatives. Afterward, compare the decision with the information that was actually available at the time.

## Exercise

Compute E for p = 0.55, W = $2, L = $2, C = $0.15. Recalculate at p = 0.45. What does the difference imply about relying on a small historical win-rate estimate?

## Conclusion

Profit is an observed outcome. An edge is an explanatory hypothesis that has survived meaningful scrutiny. Confusing the two is one of the most expensive habits in trading.

Editorial draft.
