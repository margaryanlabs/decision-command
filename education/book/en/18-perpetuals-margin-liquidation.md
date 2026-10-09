# Chapter 18. Perpetual Futures: Funding, Margin, Mark Price and Forced Liquidation

## A perpetual is a contract, not necessarily ownership of coins

A spot buyer acquires the underlying asset or a custody claim. A trader in a **perpetual derivative** obtains contractual price exposure under exchange rules. Unlike a dated futures contract, a perpetual usually has no fixed expiry date.

Many perpetual markets use **funding payments** between long and short participants to encourage the derivative price to remain near its reference index. Exact methods are product- and venue-specific [DERIBIT-FUNDING].

## Notional exposure versus posted margin

In a simplified **linear** contract, $100 initial margin and 20× leverage give a $2,000 notional position.

If the underlying moves 3% against the position, approximate gross P&L is **−$60** before costs.

Assume, for illustration, 10 basis points in entry fees and 10 basis points in exit fees on $2,000 notional. The two costs total **$4**. Under those simplified conditions, the net result is **−$64**.

**This is not a liquidation-price calculation.** The position may have been liquidated earlier under maintenance margin and platform-specific risk rules.

## Initial and maintenance margin differ

Initial margin is the required collateral when opening a position. Maintenance margin is the minimum required during ongoing exposure under the chosen product and account regime.

The CFTC describes futures margin as a performance bond supporting fulfilment of contractual obligations rather than a down payment on the asset [CFTC-MARGIN].

Crypto platforms may use isolated, cross or portfolio margin, different contract currencies, risk tiers and forced reduction mechanisms. The shortcut “liquidation at exactly 1/leverage” omits these critical details.

## Last traded, index and mark price

**Last price** records the previous derivative trade.

**Index price** is calculated from specified underlying-market data.

**Mark price** is an exchange's model-based valuation for P&L and potentially liquidation calculations. Deribit describes mark prices based on an index and a smoothed difference from bounded mid prices [DERIBIT-LINEAR].

Mixing these definitions can make a liquidation explanation misleading, even if the visible chart itself is accurate.

## Funding is a continuing cash flow

With positive funding under the applicable convention, longs pay shorts; negative funding generally reverses the direction. Deribit's published rules describe a continuously calculated funding mechanism, displayed in an eight-hour rate format [DERIBIT-FUNDING].

For a **hypothetical** unchanged $2,000 notional and a **+0.01%** funding rate for the modelled interval, the long-side payment is **$0.20**.

Positive funding does not predict a guaranteed downturn. A trader who collects funding while taking a leveraged short can still lose much more from adverse price movement.

## Stops and liquidation are different operations

A stop is a conditional user instruction that may execute subject to market conditions. Liquidation is a venue-run response when collateral or risk conditions breach rules. It can involve forced reduction, special charges and other mechanisms. Neither is adequately explained by a single candle and a universal formula.

Derivatives open interest counts outstanding contracts under defined accounting, not a one-directional tally of all buyers. Funding and open interest may assist analysis only when their definitions and data limitations are disclosed.

## Worked combined scenario

Posted margin **$100**, notional **$2,000**, adverse price move **3%**, two illustrative transaction fees of **10 bps** each and one illustrative funding interval at **+0.01%** for a long.

Price P&L **−$60**; entry/exit fees **−$4**; funding **−$0.20**. Total **−$64.20**, or **−64.2% of starting posted margin**.

This assumes the position survives to the end and that the same notional is used throughout; it is **not** an assertion that an actual exchange would permit the position to remain open.

## Reader exercise

Explain why the price at which a market order executes may differ from the **mark price** used for margin assessment. Which additional exchange-specific inputs are needed before attempting a liquidation-level calculation?

## Conclusion

Perpetuals combine price exposure with collateral rules, recurring funding and platform-defined forced-liquidation mechanisms. The contract, not just its chart, must be understood.

**Sources:** [CFTC-MARGIN], [DERIBIT-FUNDING], [DERIBIT-LINEAR], [COINBASE-ORDERS]. Editorial draft.
