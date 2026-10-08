# Chapter 04. Leverage Does Not Create Capital

## A position is not a bank balance

A trading interface displays a $5,000 position, but the trader has posted only $100 in initial margin using 50× leverage. The trader does not own $5,000 of risk-free capital. Their exposure is $5,000 and their posted margin is only a small buffer against losses.

In a deliberately simplified linear example, a 1% adverse price move creates a $50 loss, equivalent to half the initial $100 margin. A 2% adverse move implies a $100 loss before costs and margin rules. **This is not a liquidation-price formula.** Maintenance margin, mark price, fees, contract design and exchange rules mean liquidation may occur sooner.

## The exposure equation

For a basic unhedged linear position:

Notional N = posted margin M × leverage λ.

Approximate P&L = N × fractional price move r.

Approximate P&L relative to margin = λ × r.

For M = $100 and λ = 10, N = $1,000. A 3% adverse move implies a $30 loss before costs, or 30% of the posted margin.

Leverage magnifies both favourable and unfavourable market moves. It does not improve the expected return on one dollar of market exposure.

## A stop is not a guaranteed exit price

A stop-market order generally triggers a market order once a condition is reached. In a fast, thin market, execution may occur away from the trigger. A stop-limit order can fail to fill at all. Your planned downside and your realised downside can differ.

Risk also includes platform access, order-book depth, counterparty failure and custody problems. Those risks do not disappear because a chart looks favourable.

The CFTC warns that margined crypto derivatives can require additional funds or lead to losses larger than initial investment, depending on the terms [CFTC-RISK]. The SEC explains forced-sale risks in securities margin accounts [SEC-MARGIN]. Specific crypto venues have different rules, so never transplant one liquidation rule indiscriminately.

## Why small accounts chase large leverage

When a small account cannot produce large absolute income at moderate percentage returns, leverage may look like the missing ingredient. But it changes the scale of consequences, not the evidence behind a strategy.

## Exercise

With $100 margin and 20× leverage, estimate notional exposure. What is the approximate P&L on a 1% adverse move? Name three exchange-specific variables that affect the real liquidation boundary.

## Conclusion

Leverage is an exposure-management tool, not an edge. Used without understanding execution and margin, it can turn a modest forecasting error into a catastrophic capital loss.

Sources: [CFTC-RISK], [SEC-MARGIN]. Editorial draft.
