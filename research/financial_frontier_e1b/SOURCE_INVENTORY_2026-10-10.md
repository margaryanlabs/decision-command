# Financial Frontier · E1B-0 · Historical depth source inventory
**Discovery date:** 2026-10-10 UTC · **Market source verified:** directory listing only · **Scientific result:** NONE

## Source actually inspected
Provider-hosted directory listings at:
- https://quote-saver.bycsi.com/orderbook/linear/BTCUSDT/
- https://quote-saver.bycsi.com/orderbook/linear/ETHUSDT/
- https://quote-saver.bycsi.com/orderbook/linear/SOLUSDT/

Checked with live page extraction on 2026-10-10; verified file names against the expected date/depth pattern. This inspection did **not** download or decompress a historical ZIP file, establish that each file returns HTTP 200, or verify source rights or packet continuity.

| Contract | BTCUSDT | ETHUSDT | SOLUSDT |
| --- | ---: | ---: | ---: |
| Named daily ZIP files | 1,361 | 1,361 | 1,361 |
| First dated file | 2023-01-18 | 2023-01-18 | 2023-01-18 |
| Last dated file | 2026-10-09 | 2026-10-09 | 2026-10-09 |
| Named ob500 days | 946 | 946 | 946 |
| Named ob200 days | 415 | 415 | 415 |
| Calendar-date gaps in directory names | 0 | 0 | 0 |
| Start of ob200 series | 2025-08-21 | 2025-08-21 | 2025-08-21 |

**Caution:** Zero missing *filenames* is NOT proof of a complete daily file, zero missing order-book updates, data accuracy, archive downloadability, trading-session availability or source permission. Daily depth changes from **500** to **200** in the file names; this is a structural source break and must be studied as an independent measurement regime. Do not cross that boundary within one naive time-series analysis.

**Crucial protocol distinction:** These archives are named **ob200 / ob500**. They are not identified as the new **orderbook.full** stream launched on Bybit Futures in August 2026. The full-depth stream has a REST-bootstrap and **consecutive update-id** rule that must **not** be assumed for legacy ob200/ob500 archives. For archived limited depth use a separate bounded-depth reconstruction, record coverage and stream resets, and mark sequence continuity as UNVERIFIED until independently checked against source/capture documentation or redundant sources.

## New bounded ingestion probe

Added standard-library-only offline tools: 
`research/financial_frontier_e1b/archive_probe.py` and `tests/test_archive_probe.py`.

This tool **only reads directory metadata by default**:
~~~sh
python -m research.financial_frontier_e1b.archive_probe --symbol BTCUSDT
~~~

To expressly authorize a **single bounded archive download**, with a compressed-size cap, no overwrite, SHA256 and a limited JSONL sample:
~~~sh
python -m research.financial_frontier_e1b.archive_probe \
  --symbol BTCUSDT --date 2026-10-08 --download \
  --max-download-bytes 200000000 --max-sample-rows 1000 \
  --output-dir ./research/financial_frontier_e1b/.local-archives
~~~
Output defaults to `scientific_claim=NONE`, `sequence_continuity_proven=false`, `historical_full_depth_verified=false` even on successful sampling. Download one market/date at a time to avoid unexpected bandwidth/storage bills. Inspect archive usage rights before storing or republishing; never commit downloaded market payloads to GitHub.

## Research admission before E1B-1 can run
1. Independently verify the ZIP is downloadable and parseable, record **SHA256, exact content, type and completeness**; allow partial raw input only as exploratory.
2. Full-day file integrity, CRC-verified full reading and sequence continuity / reset / timerange matching are separate gates, not implied by 1000-packet sampling.
3. Normalize depths, tick changes, instruments, UTC capture times; compare last event on one day with the next day's first aligned snapshot.
4. Require a sequence-complete **actual full L2** archive with signed or fully verified provider-native event identity for the confirmatory E1B hypothesis, alongside synchronized trades and adverse outcomes. The new `orderbook.full` REST-bootstrapped feed is documented at https://bybit-exchange.github.io/docs/v5/websocket/public/full-ob.
5. If usable archive data remain **only** ob200/ob500 limited-depth, create a separate sensitivity analysis: confirmed coverage inside fixed 5/10 bps band, source-specific packet-completeness assumptions, heavy censoring, placebos, and **do not** publish it as a confirmed full-depth market law.
6. Pre-register holdouts and models; compare against strong microstructure baselines, with block-bootstrap uncertainty, calibration and multi-venue replication. Any discovered effect needs independent experimental review and separate VETO shadow governance.

**Source inspection is a genuine acquisition feasibility result; no historical E1B market experiment has yet been executed.**
