# VETO FINANCIAL FRONTIER H020 — event-time 1m research, 10 October 2026

## Purpose and scientific status
The H018/H019 fixed-hour window missed brief VETO periods. H020 reads the actual published DECISION_CHANGED timestamp and requests the subsequent **real 1m public exchange trade candles**, not synthetic datasets or broker execution records.

NO ACTUAL PROFITS, EXECUTABLE FILLS, LOST OPPORTUNITY, REAL AVOIDED LOSS, OR STATISTICALLY VERIFIED ALPHA ARE CLAIMED. Cases are selected after prices happened. Future prospectively recorded evidence and an independent holdout remain missing.

## Reproducible selection and anti-leakage

Source: public.veto_live_decision_history, BTC/ETH/SOL, latest 300 DECISION_CHANGED per instrument, anon-RLS read only. Parse only WAIT→VETO or VETO→WAIT where source observed_at <= created_at; maximum publication lag 120 seconds; last 70 hours; 60min future must already have completed. Explicit stratified retrospective selection: at most six most recent veto starts, six veto releases, all chosen cases ≥60min apart. This is NOT a representative random sample; missing cases are counted as missing.

For published created_at T, first hypothetical minute anchor = (floor(T/60000)+1)*60000. The entry reference uses the OPEN of that next-minute candle, which is strictly after the publication. Load *exactly 60* consecutive complete one-minute trade candles. Horizon=5,15,60 minutes uses the CLOSE of minute bar h-1 and the next-minute entry OPEN. Missing/reordered/nonfinite bars, older or unclosed outcomes, wrong symbol/venue, future timestamp, and gaps fail closed. A candle open is NOT an executable entry quote.

## Public venues

- Binance USDⓈ-M public REST: https://fapi.binance.com/fapi/v1/klines with symbol=BTCUSDT (or ETHUSDT/SOLUSDT), interval=1m, startTime=entryMinute, endTime=entryMinute+60min-1, limit=60.
- Hyperliquid POST https://api.hyperliquid.xyz/info candleSnapshot with coin, interval=1m, startTime and endTime. Hyperliquid only provides the latest 5000 candles; 70h bounds permit the chosen event to fit.
- One bounded public read per selected event, up to 12 user-initiated sequential requests, 12s timeout each. Browser region/CORS/rate restrictions are real errors. No silent fallback, no keys, no private API.

Outcome = 10000*(future minute-close / next-minute open - 1) bps; it is uncosted market direction, NOT realized VETO PnL, spreads, funding or risk-adjusted benefit. 5/15/60 horizons of one event overlap and cannot be treated as independent forecasts.

UI shows real event-time metadata, veto/release group means and negative shares, source proof links, and a JSON receipt. DESCRIPTIVE_ONLY requires ≥4 outcomes per group over ≥2 UTC days with zero missing windows. Otherwise THIN_COHORT or PARTIAL_SOURCE. DESCRIPTIVE_ONLY is NOT an edge validation.

## Further scientific work

To test risk value, a prospective H021 must precommit reference orders, market microstructure/quotes, fees/slippage/funding, and evaluate untouched future outcomes with independent venue/time controls; no trading permission is granted by H020.
