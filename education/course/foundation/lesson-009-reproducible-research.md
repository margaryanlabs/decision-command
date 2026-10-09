# VETO ACADEMY / FOUNDATION / LESSON 009
## A Reproducible Strategy Research Protocol

**Status:** educational, partially executable workflow with LOCAL user-supplied historical price data. Not a full institutional research engine; no live trading, brokerage connection, historical data authenticity verification, calibrated alpha forecasts or statistically significant inference.

### Learning outcomes

- Validate dated close-price series: UTC time, strict chronological order, no duplicate timestamps, positive finite prices, minimum sample size and known provenance.
- Explain why price **availability time**, *bar interval*, and *attainability of execution price* are different questions.
- Distinguish a single train/test split from rolling walk-forward with fixed 90-observation training windows and 30-observation nonoverlapping holdout windows.
- Explain parameter selection restricted to previous training observations.
- Compare a fee-adjusted model result with matched-period buy-and-hold, rather than gross returns alone.
- Describe what a doubled-fee sensitivity test does not capture: spread expansion, execution failure, funding, mark/index pricing, portfolio risk and exchange outages.
- Refuse statistical significance, p-value or “proven edge” claims without further methodology.

### Workbook: five short exercises

**1. Local CSV.** Provide a small local CSV with headers exactly `timestamp,close`. UTC timestamps must be `YYYY-MM-DD` or an ISO timestamp ending with `Z`; quote fields are not supported. 140–5000 rows, max 2 MB. Explain why a valid format does NOT prove that a market trade was available or that the data is genuine.

**2. Training and selection.** The simulator evaluates three predefined SMA parameters 3/5/8 on each preceding 90-period training segment, with the stated one-way fee. It selects on training net return, without reading holdout return.

**3. Holdout evaluation.** Apply the training winner unchanged to the next 30 periods. Then move forward 30 periods and repeat. Up to the last 12 nonoverlapping test folds are reported. Summaries link return factors over tested folds; do NOT claim that they summarize all uploaded history.

**4. Execution limitations.** SMA signal for hypothetical [t,t+1] holding interval only depends on closes through t−1. A modelled price fill at exact close[t] remains optimistic and unverified. Discuss the absent queue priority, spread, order book, latency, market impact and venue-specific trade restrictions.

**5. Stress.** Double the fee when evaluating each already frozen holdout parameter, without selecting a new SMA based on stress results. Compare linked net return. Why would sudden loss of liquidity require a different scenario and dataset?

### Assessment

Explain why the following claim is unsound:

> “Our backtest on 700 downloaded closes produced +18% versus +8% buy-and-hold over twelve walk-forward periods. Therefore the model is 92% accurate and is ready for fully automated live crypto trading.”

Identify uncertainty of price provenance, period cadence, repeatedly reused tests, omitted multiple-testing correction, plausible execution, fees, regime dependency, correlation across windows and mismatch between annual returns and hit-rate probabilities.

### Methodology contract

- Input is a **local browser file** or explicit **synthetic demo**. No exchange API or network upload.
- CSV parser only checks basic validity, not data authenticity or regular frequency. No OHLC volume, funding, margin or spread.
- Fixed 90-bar **rolling** training and 30-bar testing, max 12 latest folds.
- Signals use prices through t−1; estimated positions span [close[t],close[t+1]]. Exact closing-price execution is idealised.
- Training window selection uses ONLY past training returns, with predefined candidate SMA 3,5,8.
- Performance comparison uses after-fee, matched-period buy-and-hold; separate terminal positions are closed at fold boundaries by model assumption.
- Fee stress multiplies base fee by two (capped within the program's 100 bps limit). It does NOT model volatility or liquidity shocks.
- Output status permanently **NOT STATISTICALLY VALIDATED**, even if performance is positive.

### Research references

[PARDO-WFA], [WHITE-2000], [STW-1999], [BAILEY-2014], [COINBASE-ORDERS], [COINBASE-WS].

### Unreleased requirements for Professional / Quant levels

Reliable named-provider historical ingestion, immutable instrument IDs, contract metadata, timestamp availability snapshots, missing-bar controls, venue-specific execution model, cross-validation adjusted for leakage, recorded experiment history, multiple-testing corrections, confidence intervals and stress/regime scenario design remain future work. Do not market those as currently built.

### Responsive QA

Verify local file picker and 12 fold cards at 280/320/360/390/430/768/1024/1440px, mobile landscape, iPhone, Fold exterior/interior, Android and desktop; check focus and multiline labels. Vercel READY is not physical-device visual QA. The input should never be transmitted to the server.


### Optional VETO venue-history exercise (new read-only bridge)

A third data source is now exposed in Research Lab 009 in addition to synthetic demo and user-uploaded CSV:

1. Explicitly select **BTC**, **ETH** or **SOL**.
2. Press the user-triggered button **Load closed 1h candles**. No network request is triggered automatically by merely opening the education page.
3. The Academy calls the **existing VETO Hyperliquid public candle provider** (perpetual, not spot), requesting roughly 500 hourly bars. The adapter discards the most recent unfinished bar, checks strict hourly continuity and OHLC correctness, rejects stale responses and requires at least 140 fully completed observations.
4. The research window is then re-evaluated on the returned **real exchange-published historical closing prices**, with source name, contract type, last completed UTC time and observation count exposed.
5. Compare the downloaded dataset with the explicit synthetic demo. Market data is not simulated, but **signal execution is still idealised**; the research result is still NOT STATISTICALLY VALIDATED.
6. Try unplugging network access: the old dataset's exact source label stays visible and an error is shown. The program must not fabricate candles to make the UI look active.

**Do not confuse:** historical public *perpetual candle closes* with VETO's production probabilistic regimes, portfolio authority, order execution, exchange wallet records or verified historical P&L. No API keys or trading permission are required by this read-only tutorial.

**Risk footnote:** roughly 500 hourly observations offer only about 3 weeks of data. Multiple independent market regimes, statistical significance, basis/funding history and realistic cost/liquidity treatment remain OUT OF SCOPE.

**Device QA:** test the venue asset selector, loader, error state, UTC metadata, CSV upload, reset and fold cards at 280px to 1440px. Build/test readiness is not a guarantee that the external feed works in every user's region or that all devices have been visually inspected.
