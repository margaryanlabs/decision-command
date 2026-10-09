# VETO ACADEMY — LESSON 005
## Market Microstructure, Liquidity Providers and Perpetual Contract Risk

**Status:** editorial draft with working educational simulator. Not financial advice, not brokerage qualification, not a completed paid course.

### Objectives

After Chapters 16, 17 and 18, a student should be able to:

1. Distinguish last-traded price, best bid, best ask, bid-ask spread and midpoint.
2. Reconstruct a hypothetical market order's multi-level fills and compute its weighted-average execution price.
3. Explain why displayed depth can vanish, why passive orders may never fill and how slippage depends on a defined benchmark.
4. Distinguish a market maker's gross quoted spread from realised earnings after inventory costs and adverse selection.
5. Explain why cancellation alone does not establish spoofing or the intent required by relevant US derivatives rules.
6. Describe notional, initial and maintenance margin, mark price, reference index and funding without incorrectly promising a universal liquidation price.
7. Demonstrate why 20× leverage magnifies a small price move and why negative funding is not equivalent to a risk-free carry trade.

### Teaching sequence

**A. Order book (Chapter 16):** Draw a synthetic snapshot: bids 100.00 × 2, 99.90 × 3, 99.60 × 5; asks 100.10 × 2, 100.20 × 3, 100.50 × 5. Explain which side is consumed by a market buy and a market sell.

**B. Snapshot execution lab:** Buy 6 units from frozen asks. Total $601.30, VWAP $100.216666…, benchmark best ask $100.10. Price deterioration around 11.65 basis points before fees. Set quantity to 20: **only 10 units are available** and 10 remain unfilled in this frozen model. The simulator must not invent an extra ask price.

**C. Liquidity providers (Chapter 17):** Sketch a maker who quotes both bid and ask but receives only one fill. Explain inventory and adverse-selection risk. An order cancelled after one second does not prove a completed sale or spoofing intent.

**D. Perpetual contracts (Chapter 18):** With a $100 hypothetical margin, 20× linear exposure, a 3% adverse move and a 10-basis-point fee on each of entry and exit, the toy loss is $64 before funding. Apply a hypothetical positive 0.01% one-interval funding charge on the $2,000 notional: another $0.20 long-side payment, model total $64.20. This is **not** a liquidation model: a real venue could have closed the position earlier.

### Practical exercises

**1. Market order:** Explain why one screenshot of a level-two book cannot guarantee actual fill or identify ultimate counterparties. Distinguish executed prints, posted quotes and historic volume.

**2. Model source:** Write the intended source venue, timestamp, price convention, size convention, completeness of updates, taker fee assumption, slippage benchmark and failure handling.

**3. Deceptive explanatory claim:** Investigate the statement “a market maker created a wall, so it must be a coordinated manipulation”. Which observations and evidence of intent are missing?

**4. Perp pricing:** Explain why last price, index price and mark price need separate fields. List maintenance margin schedule, isolated/cross mode, balances, product settlement denomination and forced-liquidation fees as inputs that cannot be replaced by a one-line leverage formula.

### Evaluation guide

- Arithmetic and units: 40%.
- Execution and margin mechanics: 30%.
- Explicit model limitations: 20%.
- Clarity and source attribution: 10%.

Passing a knowledge quiz **does not qualify a user to trade with real capital**.

### Primary reading

- [COINBASE-BOOK], [COINBASE-WS], [COINBASE-ORDERS]
- [CFTC-SPOOF], [CFTC-MARGIN]
- [DERIBIT-FUNDING], [DERIBIT-LINEAR]

Full reference URLs and methodological cautions: `education/research/source-register.md`.

### What is not implemented here

No exchange account integration, execution engine, liquidation threshold calculation, true backtest, dynamic order-book replay or portfolio-margin simulator. The existing VETO Decision Command trading backend is deliberately untouched.

### Language review

RU is canonical research draft; EN/HY are shorter adaptations that still need professional editing for technical accuracy and readability. All lab labels are localized. This unit is part of a larger unfinished educational manuscript.
