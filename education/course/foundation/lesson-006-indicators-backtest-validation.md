# VETO ACADEMY / FOUNDATION / LESSON 006

## No Magic Indicators: RSI, MACD, Backtests and Evidence of Edge

**Status:** working educational lab and editorial lesson outline; NOT a completed professional trading certification, investment recommendation or live model. Published book chapters are preliminary RU / EN / HY drafts.

### Learning objectives

A student should be able to:

1. Explain SMA, EMA, MACD and RSI as transformations of past/current observations, not probabilistic price forecasts.
2. Distinguish a historical anecdote from a falsifiable predictive strategy.
3. Identify look-ahead leakage in feature timestamps, revised economic figures and execution assumptions.
4. Preserve an independent chronological out-of-sample segment when selecting parameters.
5. Distinguish walk-forward evaluation from one train/holdout split.
6. Account for fees, turnover and comparison with a matched-period passive baseline.
7. Demonstrate why positive OOS results in a small synthetic experiment do not establish tradable alpha.

### Guided reading

**Chapter 19:** Recalculate SMA(3) for [100, 102, 101] and [102, 101, 104]. Record how EMA initialisation affects early results. Explain why RSI=75 is NOT a 75% chance of declining prices.

**Chapter 20:** Investigate the claims in a marketing backtest. Was each feature genuinely published before the simulated decision? What candidate models were attempted? How were execution fees and spreads handled? Is the later validation period genuinely untouched?

**Chapter 21:** Separate estimated win rate from expectancy: 40% winners at +200 and 60% losers at −100 yields +20 before expenses; 70% winners at +40 and 30% losers at −120 yields −8 before expenses. Compare an after-cost training winner against later data.

### Strategy Lab 006 — interactive exercise

This lab uses **110 deterministic synthetic price observations**. It does not fetch exchange prices.

- Candidate moving-average windows are fixed at 3, 5 and 8 bars.
- Each candidate is evaluated using the same chronological training returns and the same stated one-way fee model.
- Selection is made **only** from training performance.
- The selected window remains unchanged for the later OOS segment. Both test and passive baseline start with independent exposure and matched periods, with entry/exit fees charged.
- The signal for the modelled close[t] → close[t+1] return uses only prices through close[t−1]. Execution at close[t] with one-bar signal delay is still **idealised**.
- Two illustrative future regimes can be selected for education. Changing any lab parameter after reading OOS is an additional trial and should never be misrepresented as one single untouched holdout.
- All outputs must retain status **NOT PROVEN** regardless of backtested profitability.

### Instructor scenarios

**Scenario A:** Set a low fee. Note which candidate won in-sample and whether it beat matched buy-and-hold later.

**Scenario B:** Increase the one-way hypothetical fee. Compare training and OOS returns. Record turnover and why costs degrade frequently adjusted rules.

**Scenario C:** Change the synthetic later regime. The earlier observations and training selection should remain unchanged *when the training cutoff precedes the regime change*. The holdout may change sharply.

**Scenario D:** Ask why this lab cannot predict real Bitcoin returns. List missing bid/ask spreads, exchange outages, execution delays, asset universe, instrument-specific costs, margin and borrowing, and model-selection correction.

### Grading rubric

- 35% explicit temporal information discipline.
- 25% correct arithmetic and recognition of fees.
- 25% methodological humility, omitted sources and multiple testing.
- 15% communication quality and evidence citations.

The quiz measures understanding of research limitations, not permission or competence to trade with money.

### References

[CFA-TECH], [CMT-MACD], [STW-1999], [WHITE-2000], [BAILEY-2014], [PARDO-WFA], [SEC-DAY-RISK].

See `education/research/source-register.md` for exact links, supported claims and boundaries.

### QA & future upgrades

Check lab interactions at narrow Fold outer-screen width (280px), 320px, 360px, iPhone portrait/landscape, tablet 768px, desktop 1440px and 200% browser zoom. Ensure synthetic caveats always visible and input changes never trigger exchange operations.

**Out of scope**: real historical backtesting, live trading advice, rolling walk-forward, model significance tests or account linkage. Later Professional/Quant research can add these only with data provenance, documented methodology and independent review.

**Language parity**: Russian is canonical longer draft; EN and HY are shorter adaptations and need qualified technical and linguistic editing.
