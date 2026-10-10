# VETO FINANCIAL FRONTIER — H023 PROSPECTIVE EXTERNAL SOURCE OBSERVATORY

**Created 10 October 2026, ahead of the H022 holdout window.**

## Why H023 exists

H022 froze a future research calendar and allowed manually downloading eligible historical candles afterwards. This is a valid precommitted **out-of-time historical holdout** but not a ledger proving each forecast was actually made at the time. H023 adds independently timestamped *provider receipt* records for each source mark during the H022 window, without changing that distinction: H023 records market data, **NOT** prospective model forecasts.

A source mark becomes an H023 observation only when:
1. A completed OHLC candle from either **spot OKX BTC-USDT** or **spot Coinbase BTC-USD** reaches the existing VETO Railway collector.
2. It is received strictly **60–900 seconds AFTER** its closing hour, before any other hour can be retroactively substituted.
3. DB's `clock_timestamp()` permanently stamps the insertion. A supplied `ingested_at` is overwritten, not trusted.
4. Its bar-open timestamp falls inside 11 Oct 2026 00:00 UTC — 10 Dec 2026 00:00 UTC (exclusive), exactly aligned to an hourly UTC grid.
5. Its raw HTTPS JSON response is preserved verbatim, and PostgreSQL rechecks SHA-256 against its stored `provider_body_sha256`. The extracted normalized close and base volume are also validated against a canonical provider row. Unclosed OKX candles fail.
6. It is written once only. `UPDATE`/`DELETE` always fail; duplicate workers cannot create extra marks, and missing historical hours are never filled.

## Operational architecture

- New isolated research-only table: `veto.research_h023_capture`. RLS enabled; `anon` and `authenticated` have **no raw table read permissions**. The optional `veto_worker` role has bounded INSERT/SELECT access.
- New public **summary only**: `public.veto_research_h023_public_status()` returns operator-public protocol ID, venue, count, last hourly source mark and last DB receipt time. No individual price, body, position, key or account ID leaks.
- New service module: `research_h023_capture.py` uses standard-library bounded HTTPS and only two explicitly allowlisted public exchange endpoints. It polls the immediately previous completed hour, not a historical range.
- Worker integration: `VETO_RESEARCH_H023_CAPTURE_ENABLED=1` activates an isolated task and a single existing Supabase pool connection on the **existing** `veto-intelligence` Railway process. **OFF by default**. Errors stay within H023 and cannot interfere with real trading or main Forward Paper 014.
- Client: `/research-replication` now shows actual database count/coverage separately for OKX and Coinbase, or an explicit unknown status if public summary is unavailable. A full clock window is **never** claimed to be a fully collected sample.
- Code tests: pure Python H023 source parser, mock URL requests and future hour clock guards; public TS admission tests prevent forged claims of signed exchange data, successful strategy or fabricated count.

## How to activate safely

1. Confirm the H023 SQL migration has been applied to the correct VETO Supabase project `iabqsmenoiksrnyoxabz`, and that `SET LOCAL ROLE anon` can see only the summary RPC, not the raw candle table.
2. Confirm production Railway service `veto-intelligence` is deploying **this exact code SHA**, with all Python and Node tests passing, and that its existing service can resolve both public exchanges.
3. Set `VETO_RESEARCH_H023_CAPTURE_ENABLED=1` on that **existing service only**, without accepting unrelated staged Railway changes or creating a second paid worker.
4. The first eligible source mark is the candle opening **2026-10-11 00:00 UTC**, which should be ingested **2026-10-11 01:01–01:15 UTC**. Do not claim this is a forecast or that a bar was captured before the server actually inserted it.
5. Check source row count after the first hour. If an exchange geo-blocks or rate-limits requests, record that as absence, not as simulated prices or a backfilled success.
6. Investigate missing hourly slots. They reduce coverage and may render final H022 experiment `INSUFFICIENT_EVIDENCE`; never silently repair.

**Current science status:** Zero H023 source receipts until actually observed. Even if H023 receives both providers every hour and H022 descriptive out-of-time replay later shows positive paired error delta, venue receipts do NOT prove predictive skill, independent world regimes, signed exchange authenticity, causal market science, prospective issuance of 8/32 forecasts, or real trade execution.

**No new billable service, brokerage keys, new public raw data access, real orders, or authorized H017 registration.**
