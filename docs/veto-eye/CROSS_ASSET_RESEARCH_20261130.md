# EYE-006 — Cross-Asset Intelligence, first tranche

Existing daily Relationship Lab retains seven instruments: EURUSD, USDJPY, WTI, BRENT, NATGAS, SPY, QQQ. ETF quotes remain conditional on an existing authorized provider. No new paid feeds. Existing hourly Relationship Lab remains Hyperliquid perpetuals only.

Daily: Pearson log-return correlation on 20 or 40 matched observation intervals; a previous non-overlapping return window (shared boundary price only); up to 60 rolling endpoints; sample standard deviation of interval log returns without annualization; count multi-day intervals; opposite signed period returns. Missing dates are not filled. Different intraday fixing times and varying calendar durations remain material limitations. Absolute sample r change >= 0.5 is an exploratory display threshold, not a hypothesis test, regime classification or verified structural break.

Hourly: fixed peer offsets -1h, 0h, +1h, identical 48 base returns, requiring 50 contiguous paired closed hourly returns; no lag selection/optimization, no forecast. Receipt verification enforces sample counts, time consistency and finite bounded coefficients. Lag research is observational, not evidence of predictive leadership. Daily lead/lag disabled because fixing clocks are asynchronous.

Still open: statistically calibrated structural break, regime-conditioned relationships, volatility transmission, lag robustness/out-of-sample testing, BTC vs USD and liquidity, gold vs real yields, rates and equities, cross-market calendar and licensed additional providers. No independent scientific or runtime acceptance claimed. Native TypeScript, Node, SSR, browser and exact-SHA source acceptance remain required.
