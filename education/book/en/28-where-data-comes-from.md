# Chapter 28. Where Did the Candle Come From? Historical Data Before Strategy Research

## A chart is not the original source

Before testing a crypto trading idea, ask: which exchange, trading pair, asset type, timestamp and settlement currency does the price represent? A Bitcoin spot price and a perpetual-futures mark price are not interchangeable.

A chart's closing value is not a guarantee of an executable market order at that value. The difference between posted liquidity, recorded trades and aggregated OHLC observations was explained in Chapters 16–18.

## Event time versus availability time

A macroeconomic measure may refer to one calendar month but be published later and revised again. A historical model that uses the revised value as if a trader already knew it at the earlier date has incorporated future information.

Similarly, using only today's list of surviving cryptocurrencies to construct a portfolio for years ago can introduce survivorship bias. Assets that disappeared are missing from that apparent historical opportunity set.

**Every data feature should have a source and an availability time**, not just an observation date.

## Local CSV validation does not verify authenticity

VETO Research Lab 009 accepts a browser-local **timestamp,close** CSV. Dates must be strictly increasing and in UTC (YYYY-MM-DD or ISO ending Z). Closes must be finite positive numbers; duplicates are rejected. Supported length is **140 to 5000 rows**, with a 2 MB input limit.

These checks guard arithmetic against malformed input. They do not verify that the submitted prices occurred on any exchange, or that the time series contains complete uniformly spaced bars. The file is read in the browser and is not uploaded to the project server.

The built-in demonstration is explicitly synthetic. You can supply historical prices from a source you trust, but that does not automatically establish a valid trading backtest.

## Missing bars and unknown frequency

If daily closes are present for Monday and Wednesday but not Tuesday, the Monday-to-Wednesday price ratio spans two days. Treating it as a standard one-day return changes the interpretation.

The lab **does not resample, fill gaps or verify the sampling interval**. Consistent time spacing and provenance remain the researcher's responsibility. This limitation matters for annualisation and statistical inference.

## A research data passport

Before any claim, record the provider, URL, exchange, instrument, trading hours, timestamp convention, publication delays, gaps, duplicates, price adjustments and the order-execution assumption.

Then state what a positive test would actually mean. A reliable source and a clean CSV are prerequisites, not evidence of future returns.

## Exercise

Why is a recorded closing price not necessarily an executable quote? What does it mean for a historical macro feature to be revised after its release? Why might a chronologically valid CSV still be inappropriate for strategy research?

## Conclusion

A perfectly precise formula cannot repair unknown market data. **Provenance and time-availability checks must precede model fitting.**

**Sources:** [COINBASE-WS], [COINBASE-ORDERS], [WHITE-2000], [PARDO-WFA]. English draft, shortened adaptation; professional review pending.
