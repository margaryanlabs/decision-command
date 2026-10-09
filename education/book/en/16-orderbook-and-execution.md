# Chapter 16. The Order Book: Why the Displayed Price Is Not Your Execution Price

## Last trade, best bid and best ask are different things

A trading app shows that an asset last changed hands for $100. You want to buy six units. Does that mean the purchase costs exactly $600? Not necessarily.

**Last price** is the price of a previous trade. **Best bid** is the highest visible order to buy. **Best ask** is the lowest visible order to sell. An immediate buyer must encounter available sell orders, not simply the price of the previous transaction.

Coinbase describes live trade history and the order book as separate elements of its Advanced Trade interface [COINBASE-BOOK].

## A synthetic ask book

Assume the following available asks in a completely hypothetical, static order book:

**$100.10 — 2 units**

**$100.20 — 3 units**

**$100.50 — 5 units**

A market buy for six units consumes two at $100.10, three at $100.20 and one at $100.50. Its total before fees is:

**2 × 100.10 + 3 × 100.20 + 1 × 100.50 = $601.30.**

Its volume-weighted average execution price is **$100.2167**. Compared with the starting best ask of $100.10, that is a deterioration of approximately **11.65 basis points**.

This is a **frozen snapshot model**, not a forecast of actual execution. In real markets, prices and available sizes change between submission and matching, and hidden liquidity, market protections and routing may matter.

## Spread is only part of execution cost

If best bid is $100.00 and best ask is $100.10, the absolute spread is $0.10 and the midpoint is $100.05. Relative spread at the midpoint is $0.10/$100.05 ≈ 0.09995%, or roughly **9.995 basis points**.

That number does not describe the full price impact of a large order. In the earlier example, buying six units requires walking up several ask levels.

## Market versus limit versus stop

A **market order** attempts prompt execution at available prices, often subject to venue-specific safeguards. A **limit buy** caps the price paid but does not promise a fill. A **stop** triggers a subsequent instruction, which may face slippage or remain unfilled depending on order type and market conditions.

Coinbase's order documentation distinguishes these order types and warns that protective stop mechanisms may not execute as intended in extreme volatility [COINBASE-ORDERS].

Posting a limit order does not guarantee a maker fee or a profit. The venue's classification depends on whether the order adds liquidity or immediately removes it, and an unfilled order contributes no realised trade.

## Snapshot depth is not a commitment

Visible orders can be cancelled, replaced or partially filled. Correctly reconstructing an order book from exchange data requires handling snapshots and incremental updates with correct ordering. Coinbase identifies its WebSocket Level2 channel as suitable for maintaining an order book [COINBASE-WS].

Even a perfect snapshot cannot tell you what every participant will do next.

## Slippage needs a defined benchmark

“Slippage” may refer to price difference from an arrival quote, a midpoint, a best ask or another reference. These are not equivalent. Always state the benchmark, observation time and whether fees are included.

In our six-unit example, the benchmark is **the initial best ask**. A different benchmark would produce a different slippage figure.

If the visible book contains fewer units than requested, a responsible simulator reports the unfilled quantity. It does **not** invent sellers at the last shown price.

## Reader exercise

Compute the average price to buy one unit, six units and ten units from the hypothetical book. Then explain why a limit buy at $100.10 cannot fill six units immediately from the displayed snapshot.

## Conclusion

Markets display quotes, but orders execute against **specific available quantities at specific prices**. A trader who understands this distinction is less likely to confuse a chart price with a guaranteed cash outcome.

**Sources:** [COINBASE-BOOK], [COINBASE-WS], [COINBASE-ORDERS]. Editorial draft, no live quotes or financial advice.
