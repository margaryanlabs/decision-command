# Chapter 20. How Backtests Deceive: Future Data, Overfitting and Hidden Costs

## The claim “historically proven” needs an audit

A strategy presentation shows a smooth equity curve and 480% hypothetical profit. But what parameters were tested? Were prices genuinely available to the strategy at each decision? Were fees and slippage charged? Was the holdout dataset used repeatedly?

Without these details, a backtest can be a measure of how well someone fit yesterday's noise.

Bailey and colleagues document how searching many configurations can produce high simulated performance in-sample that fails to persist out-of-sample [BAILEY-2014].

## Look-ahead bias and availability time

A historical feature may have a timestamp for when an economic event occurred and a different timestamp for when data were **published or accessible**. Using revised numbers as if a trader knew them immediately can leak future information.

For candles, one common mistake is generating a signal from the final closing price of a candle and recording execution at that same closing price, even when that price would not have been known when the trade was submitted.

A legitimate model must specify signal calculation time, processing delay, order submission time and a plausible execution assumption. Future-index membership and today's list of surviving assets can also contaminate past decisions.

## Training versus holdout

**In-sample** observations are used for choosing rules or parameters. **Out-of-sample** observations are kept away from this selection process.

Suppose an analyst tests three moving-average windows — 3, 5 and 8 — on earlier data. The chosen window is frozen before evaluating the later segment. If the analyst inspects that segment, adjusts the settings and tests again, the holdout is no longer untouched.

**Walk-forward analysis** repeatedly optimises on earlier windows and checks fixed choices on subsequent unseen windows. Pardo discusses the purpose and methodology of such evaluations [PARDO-WFA]. But walk-forward can also be overfit if its own methodology is adjusted after viewing outcomes.

## Data snooping and the best of hundreds

When an analyst tries 300 random variants, the best result may look remarkable purely by chance. White's Reality Check and research on technical trading rules address the multiple-testing problem [WHITE-2000] [STW-1999].

A truthful report includes the number of attempted candidate strategies, missing-data treatment, time period, instrument selection, market regime and negative experiments.

## Costs are not optional

A strategy that changes positions often can spend a material part of its hypothetical gross profits on fees, spreads and slippage. SEC investor education highlights the expenses and risks involved in frequent trading [SEC-DAY-RISK].

A defensible study includes realistic costs, an appropriate benchmark, turnover, maximum drawdown and uncertainty about the number of observations. Positive total return alone does not establish superiority to a cheaper alternative.

## A practical model card

Record: hypothesis, exchange and instrument, bar timestamps and time zone, publication lags, price source, order model, execution delay, commissions, spread and impact assumptions, candidates tried, selected parameter, training/OOS ranges, code version and failure criteria.

A strategy that fails independent validation should be reported as a failure rather than quietly deleted.

## Reader exercise

Why is using a macroeconomic figure revised six months later an information leak? What happens to the integrity of an out-of-sample claim if the strategy is retuned after viewing its result? How might a high-turnover strategy turn negative after fees?

## Conclusion

A backtest is valuable if it can expose a poor idea. It is dangerous when made into marketing without reproducible assumptions. The job is to test what could have been known, not to admire hindsight.

**Sources:** [BAILEY-2014], [STW-1999], [WHITE-2000], [PARDO-WFA], [SEC-DAY-RISK]. English editorial draft, shorter than RU canonical edition.
