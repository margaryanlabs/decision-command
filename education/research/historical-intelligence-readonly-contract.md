# VETO HISTORICAL INTELLIGENCE / Research Capsule 010 (October 2026)

## Implemented boundary

This is a **read-only, on-demand, browser-based long-range data and reproducibility layer** inside the existing VETO Academy RESEARCH LAB 009. It is not an operational historical warehouse, full exchange price database, institutional backtest or real trading service.

### Venue matrix — do not combine these as identical instruments

| Selection | Market | Venue | Requested history | Mechanism | Actual restrictions |
| --- | --- | --- | --- | --- | --- |
| BTC/ETH/SOL + Hyperliquid | public perpetual trade candlestick closes, 1h | Hyperliquid | 500 bars (~21 days) | Existing VETO `fetchCandles`, `POST /info candleSnapshot` | Exchange offers up to latest 5000; our current bridge requests 500. |
| BTC/ETH/SOL + Binance USDⓈ-M | BTCUSDT/ETHUSDT/SOLUSDT public USDⓈ-M futures PERPETUAL trade candlestick closes, 1h | Binance Futures | **4320 bars (~180 days)** | New browser `GET /fapi/v1/klines` in 1000-bar sequential pages | Five user-triggered public requests. Venue may return errors or deny requests depending on geography, API capacity, browser CORS and limits. |
| User CSV | local user-provided closing prices with UTC timestamps | user | 140–5000 rows | Local File API, no submission | Valid format ≠ verified market source; cadence may be irregular. |
| Synthetic Demo | deterministic artificial prices | none | 480 rows | Local generator | Unrelated to any market's realised prices. |
| Research Capsule replay | previously exported closes and settings | local unverified replay | 140–5000 rows | User-imported JSON with local SHA-256 verification | SHA-256 is **not** an exchange signature. Replay never claims live venue authority. |

Sources:
- Binance USDⓈ-M futures `GET /fapi/v1/klines`: https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data ; documented query keys `symbol,interval,startTime,endTime,limit`. Maximum documented limit 1500; implementation deliberately requests ≤1000 per page.
- Hyperliquid info endpoint `candleSnapshot`: https://hyperliquid.gitbook.io/Hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot ; only 5000 most recent candles publicly returned by venue. Our previous bridge uses only 500 most recent, avoiding false historical depth claims.

### Exact Binance 180-day loader contract

1. Start only after user explicitly chooses exchange, asset and clicks load. No private auth or account credentials.
2. Pin a single current client timestamp, build a last-completed UTC hour boundary with a 5-second finality buffer. Target last 4320 contiguous 1h intervals, source `symbol=BTCUSDT|ETHUSDT|SOLUSDT`, `interval=1h`.
3. Send **five sequential requests** for counts 1000/1000/1000/1000/320 with pinned endTime. Each has a 15-second abortable timeout and only public `Accept:application/json` headers.
4. Parse kline tuple indices 0–8 to OHLCV + trade-count; require exact returned page length, correct first open timestamp and exact one-hour step for all pages. Reject duplicates, out-of-order or missing periods rather than filling, interpolating or reordering.
5. Apply shared data gate to full 4320 bars: price positivity, coherent OHLC envelope, non-negative volume/trades, UTC hour aligned, inclusive close-time, completed bars, ≤3h stale response.
6. Surface source provenance in UI: **Binance USDⓈ-M · asset · PERPETUAL · 1H · PUBLIC READ ONLY**. No mark price, funding, bid/ask, order book, quote-volume reconciliations or independent cross-venue audit. Binance USDT settlement differs from Hyperliquid quote and trade conventions; do not claim a zero-basis apples-to-apples portfolio series.
7. If unavailable, show error; never silently substitute invented prices or stale market evidence under a real source label.
8. The SMA training/test method still uses a **simplified exact close price execution** and outputs **NOT STATISTICALLY VALIDATED**. Additional history does not certify alpha.

### Portable research capsules: validation, not source authenticity

- `createResearchCapsule(series, fee)` exports a self-contained JSON: version, creation UTC, explicit source self-description, UTC close-time array, one-way fee, fixed 90/30 bar parameters with candidate windows 3/5/8, full fold results and linked test returns.
- SHA-256 is taken over a deterministic `JSON.stringify(payload)` to catch accidental changes. **Anyone can edit both data and checksum; this is not a trusted third-party signature or a tamper-proof ledger.**
- `validateResearchCapsule(json)` checks schema/hash, row count, prices, chronological UTC input and parameters, recomputes all strategy folds and rejects mismatched results. File limit 550 KB to limit CPU and memory.
- **Trust downgrade is mandatory**: replayed snapshots are categorised as **`uploaded`**, labelled `REPLAYED CAPSULE · UNVERIFIED SOURCE · LOCAL ONLY` even if the metadata claims an exchange. This avoids laundering untrusted files back into live trusted venue evidence.
- Exports and imports occur in the browser, without cloud persistence, Supabase or passwords. The local file is a portable user-controlled archive, **not** automatically backed up, retention-controlled or audited by VETO servers.

### Explicitly NOT implemented

- Server-side historical candle warehouse, automatic scheduled ingestion, immutable snapshots or versioned long-term storage.
- Historical maker/taker commissions, order book or depth, spread, slippage, execution queues, outages, funding cash flows, margin/liquidation and realistic hedging.
- Cross-venue asset identity reconciliation, time-alignment comparison, independent proof of quotes or validated profitability.
- Decision bot changes, order execution, private exchange keys and risk-governance overrides.
- Browser screenshot QA at 280/320/360/390/430/768/1024/1440 pixels or proof of availability from all user regions.

### Research next steps (not release claims)

1. Address venue-region/CORS access via properly governed, cached **read-only server proxy**, with circuit-breakers and rate budgets, if direct browser fetch fails for eligible users.
2. Add an immutable timestamped external dataset store, versioning and source license review *only with explicit infrastructure authorization*.
3. Add funding history, bitemporal feature availability, equal-currency cross-venue comparison, and executable-depth stress scenarios.
4. Add rigorous statistics with multiple-testing corrections, out-of-time holdout governance and documented data quality audit.
5. Independently test file controls, iPhone/Fold/mobile and narrow-screen accessibility before claiming hardware-specific visual validation.

**Release acceptance:** `test:academy` adds deterministic fake-fetch pagination, malformed/timed-out public feed tests and SHA/replay regression checks. No test automatically calls public Binance APIs or sends real financial orders.
