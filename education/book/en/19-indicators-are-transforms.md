# Chapter 19. Indicators Do Not Know the Future: RSI, MACD and Moving Averages

## A neat signal is not an edge

A chart has green arrows and an RSI crossing a line. The next candle rises, and the marketing post declares victory. This is an example, not a complete test.

Technical indicators are **transformations of observed price, volume or related inputs**. They can summarise momentum or trend, but do not supply independent knowledge of what a price must do next. The CFA Institute's technical-analysis material covers moving averages and oscillators as methods, not guarantees of profitable trading [CFA-TECH].

## Moving averages are arithmetic

For three closing observations 100, 102 and 101, the **SMA(3)** is (100+102+101)/3 = 101. When the next closing observation is 104, SMA(3) becomes (102+101+104)/3 ≈ 102.33.

A longer window smooths more history but responds more slowly. A shorter window reacts faster, including to noise. A moving-average crossover describes how derived lines changed; it is not a probability that the next return will be positive.

The exponential moving average can be described recursively as **EMA_t = α × price_t + (1−α) × EMA_(t−1)**, often with α = 2/(N+1). Different initialisation rules can change early values.

## RSI is not a probability

The **Relative Strength Index** is typically displayed on a scale from 0 to 100 and is derived from relative average upward and downward changes. Its numerical value is not a calibrated chance of a market event.

For example, **RSI = 75 does not mean 75% probability of a decline**. Strong trends can keep an oscillator near high values for extended periods. Interpretation requires a precise lookback definition, smoothing method, tested decision rule and transaction costs [CFA-TECH].

## MACD is another price transformation

A common MACD construction subtracts a slower exponential moving average from a faster one, conventionally using 12 and 26 periods, and compares the difference with a nine-period signal EMA [CMT-MACD].

Putting RSI, MACD and SMA on the same screen does not magically provide three independent evidence streams; they can be highly dependent features based on the same price history.

## Support, resistance and subjective pattern recognition

Where precisely is the “support” line? Are candle wicks counted, or only closes? How many touches are required? How far apart? If the analyst moves the line after inspecting the whole chart, apparent predictive precision may be a result of hindsight.

A scientific hypothesis needs an objective rule written **before** the validation, including level tolerance, timestamp, eligible assets and what counts as failure.

## Parameter search makes impressive charts easier

Trying 500 window settings and displaying only the best result does not constitute an independent test. Academic work on technical trading-rule data snooping and backtest selection bias explains the danger [STW-1999] [BAILEY-2014].

The appropriate response is a holdout period, out-of-sample testing and complete accounting for trading friction and the number of candidate models considered.

## Reader exercise

Compute SMA(3) for 100,102,101 and then for 102,101,104. Explain why RSI 75 is not a 75% probability. Write an unambiguous rule for a support-level break that could be checked using only information available at the time.

## Conclusion

Indicators are useful ways to transform observations, not promises of tomorrow's price. A real edge requires a predefined rule, reliable inputs, honest validation and after-cost results.

**Sources:** [CFA-TECH], [CMT-MACD], [STW-1999], [BAILEY-2014]. Shorter English editorial adaptation; pending technical review.
