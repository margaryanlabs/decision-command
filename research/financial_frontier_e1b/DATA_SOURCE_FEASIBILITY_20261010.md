# Financial Frontier · E1B Data Source Feasibility Memo
**2026-10-10 | RESEARCH ONLY | candidate source identified, dataset not validated**

## New external evidence
A public directory listing exists for Bybit-market order-book archives at:
- https://quote-saver.bycsi.com/orderbook/linear/BTCUSDT/
- https://quote-saver.bycsi.com/orderbook/linear/CYSUSDT/

The BTCUSDT listing begins on **2023-01-18**, with files named by day such as 2023-01-18_BTCUSDT_ob500.data.zip. It also contains later ob200 daily files. An independent public description claims archives contain a snapshot followed by updates: https://www.manifoldbt.com/guide/free-crypto-tick-data . A third-party downloader describes the Zip as JSONL with snapshot and delta types: https://github.com/Anton495/bybit-data-downloader/blob/main/README.md

**Crucial scientific distinction:** archive listings and third-party descriptions are *not* evidence that historical update IDs are gap-free, that their 200-level update semantics match the newer official full-orderbook u+1 stream, or that storage/license rights permit our processing. Do not feed an ob200 data file to the full-depth replay without a **validated format adapter and source license**. Do not treat 200-level depth as actual unlimited depth. Band coverage must be confirmed per event; gaps/reset/snapshot alignment must be logged and quarantined.

## Acquisition attempt & outcome
- Attempted a single small-market daily file: CYSUSDT, 2026-01-01.
- File download through the available runtime **failed**; no bytes received, no archive inspected.
- Therefore **zero real historical L2 observations were processed by E1B in this run**. No real scientific result / edge established.

## Data readiness gate
1. Retrieve one complete small daily archive and inspect **only** its first 5 messages, fields, schema versions, update semantics, date range, coverage and license.
2. Independently compare canonical source against Bybit's official orderbook documentation; archived partial-depth streams may NOT have the same update ID behavior as the 2026 full-depth stream. https://bybit-exchange.github.io/docs/v5/websocket/public/full-ob
3. Hash original ZIP and extracted file, limit zip expansion, verify CRC, timestamp monotonicity, missing updates, update resets and price band completeness.
4. If source is sound, develop an **archival adapter with its own provenance/methodology version**. Reject or quarantine any unreconstructable segment; do not weaken BookRebuilder's full-stream sequence requirements.
5. Prioritize BTC/ETH/SOL after a validated pilot, and select untouched stress/calm intervals plus an independent venue. Track data rights, costs, selection bias and expiry.

## Internal VETO finding
The reviewed existing VETO worker uses partial top50 book subscriptions and approximately 1-second coalesced writes with no per-full-depth event trail in raw_orderbooks schema. Its presence in ClickHouse alone does NOT verify a suitable E1B historical full orderbook capture. Provider-native raw_observations may need separate inspection under read-only privilege.

## Scientific status
**Data source candidate found; dataset download & provenance validation PENDING; E1B historical test NOT RUN.** Do not update the public ledger's score, probability, or discovery status.
