# Chapter 29. Walk-Forward: Forcing a Strategy to Face Unselected Future Data

## The best of many backtests may simply be the luckiest

An analyst tests hundreds of indicator settings and publishes only the historical winner. If selection and claimed validation occur on the same data, the evidence is contaminated.

Halbert White's research explains the **data-snooping** problem of reusing a historical series for both model selection and inference [WHITE-2000]. Robert Pardo outlines **walk-forward analysis** as a framework for choosing parameters on earlier observations and evaluating the frozen rule on later, unseen observations [PARDO-WFA].

Neither framework guarantees future profits. The point is to design a test that can fail honestly.

## Rolling chronological windows

The Research Lab uses a predefined research family: SMA windows **3, 5 and 8**. In each fold, it evaluates the windows across a **90-observation training segment**, selects the highest hypothetical after-fee performer and then checks that fixed choice in the **next 30 observations**.

The lab can show up to **12 recent non-overlapping test windows**. Older observations may be used for training or fall outside the reported test range. The results therefore describe the *displayed holdout folds*, not necessarily every bar in the input file.

The next fold advances chronologically and repeats the selection process. This is a **rolling fixed-length train/test design**, not an expanding training window.

## Preventing one simple kind of look-ahead

The SMA signal for modelled holding interval [t,t+1] is based only on closes available through t−1. This avoids using the outcome of the holding interval to compute its signal.

The model nonetheless assumes hypothetical exposure from **close[t] to close[t+1]**. Exact close[t] execution is not guaranteed in live trading; real bid/ask spreads, routing, latency and order matching are absent. A temporally valid signal does not make the execution model realistic.

## Compare like with like

Each held-out fold contains results for the frozen SMA and for buy-and-hold over the same interval using a stated one-way fee. The summary compounds returns across **sequential non-overlapping** holdout folds.

Buy-and-hold is a reference point, not a universally safe alternative. Relative performance should be interpreted alongside volatility, concentration, costs and drawdown. A strategy can have a positive nominal return and still lag a suitable benchmark.

## Why this is not a significance test

Changing the CSV file, the fee assumption or the candidate settings after looking at holdout results amounts to further search. It consumes the independence of the supposedly untouched validation.

Multiple-testing studies and research on backtest overfitting explain why the number of attempted models must be disclosed [STW-1999] [BAILEY-2014].

The Research Lab **does not calculate p-values or perform White's Reality Check**. Its verdict is **NOT VALIDATED**, regardless of how attractive the demonstration's returns appear.

## Exercise

Which observations are allowed in the training stage? Why does selecting an SMA after inspecting test performance invalidate the independence of that test? How does a doubled trading fee stress differ from a liquidity stress?

## Conclusion

Walk-forward is a process for confronting an idea with data it did not choose. It is not a certificate that future returns will behave the same way.

**Sources:** [PARDO-WFA], [WHITE-2000], [STW-1999], [BAILEY-2014]. Editorial adaptation.
