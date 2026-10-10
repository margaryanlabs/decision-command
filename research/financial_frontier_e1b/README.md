# MARGARYAN LABS — Financial Frontier E1B
## Conditional Liquidity Recovery · Strict L2 Replay · October 10, 2026

**RESEARCH_ONLY. A scientific discovery is NOT established. This is not part of VETO production trading.**

### Software components
- Strict offline Bybit FULL-depth snapshot and consecutive delta reconstruction. Rejects sequence gaps, resets, malformed updates, crossed books and insufficient depth coverage; never infers a missing message.
- Fixed absolute anchored price bands; recovery relative to a **past-only median frozen at shock start**.
- Competing endpoint classification: RECOVERY, ADVERSE_MOVE, AMBIGUOUS (same-frame tie; cannot know order), RIGHT_CENSORED. Only prior completed recovery episodes can become research features.
- Censor on gaps, interruptions and finite horizons; suppress duplicate unresolved depletion events.
- Local JSONL CLI emits checksum, invalid-row count and NONPRODUCTION status, with no network, API keys, LLM calls or execution permission.

Run:
    PYTHONPATH=. python -m unittest discover -s research/financial_frontier_e1b/tests -p 'test_*.py' -v
    PYTHONPATH=. python -m research.financial_frontier_e1b.cli --jsonl /path/to/capture.jsonl --source "named provenance" --source-type historical-unverified

The input file MUST contain an original REST full orderbook snapshot synchronized by Bybit's full-depth sequence+update ID protocol with actual consecutive WebSocket full deltas. The program can validate sequences but CANNOT independently certify the original capture's authenticity. A once-per-second TOP50 observation, sampled Binance bookDepth, or OHLCV bar cannot substitute. Contracts and data rights require separate verification.

### Code-level data availability finding
- In main, services/veto_intelligence/veto_intelligence/collector.py subscribes to the Bybit **orderbook.50** feed, materializes up to 50 price levels and delivers coalesced snapshots roughly once per second (BOOK_FLUSH_INTERVAL_SECONDS = 1.0).
- The ClickHouse schema's raw_orderbooks table stores level JSON but does not include full event update ID, sequence ID or each individual full depth delta, and has a 30-day TTL.
- Other provider-native raw observation tables may have generic sequence IDs, but actual historical completeness/rights were NOT checked.
**Therefore the currently reviewed collector path is not sufficient evidence of a reconstructable historical E1B full-depth archive.** This is not an assertion that other warehouse sources contain no useful data.

### Actual hypothesis and rejection criteria
H0: after controlling for last spread, depth, OFI, realized volatility, venue and instrument, previously completed depletion recovery times add **zero** incremental information on adverse movements at pre-registered horizons.

H1: the history contains robust extra information, reproducible across untouched time periods, instruments and venues. Prior literature has long studied LOB resilience; merely measuring recovery is NOT novel.

Data-quality gate: sequence-complete legally usable real L2 from two venues including stress regimes, UTC times, trade aggressor prints, latency and gap statistics. Missingness near crashes can be informative and must not be treated as missing-at-random. Predetermined purge/embargo, independent OOS, multiplicity protection, adversarial alternative models, block/bootstrap inference and calibration are mandatory.

Competing event definitions:
  1. Observed depleted depth relative to pre-event fixed median.
  2. Anchored displayed depth reaches recovery threshold before adverse mid change.
  3. Adverse move happens first; both seen together become AMBIGUOUS.
  4. Horizon end, gap or truncation becomes censored; censored events NEVER count as recovery.

**This remains an observational quote-band proxy**, not identified true liquidity creation: queue position, trade versus cancel attribution, invisible liquidity and quote migration all require further data.

### Sources (reviewed)
- Bybit official full depth stream and sequence guarantees: https://bybit-exchange.github.io/docs/v5/websocket/public/full-ob
- Earlier order-book resilience point-process work: https://www.sciencedirect.com/science/article/pii/S1386418106000528
- Order-book depth and spread resilience: https://www.sciencedirect.com/science/article/pii/S0165188915001797
- Strong contemporary LOB forecasting benchmark: https://doi.org/10.1016/j.ijforecast.2024.02.001
- Binance sampled bookDepth caveats: https://github.com/binance/binance-public-data/issues/437
- Binance archive anomaly discussions: https://github.com/binance/binance-public-data/issues/431

### AI Research Laboratory and public journal
PR #449 holds the independent offline autonomous research-lab v0.2, stacked on E1 PR #447. This module is proposed as a future separately reviewed **offline** adapter. It does not import from PR #449 or main VETO worker. The public Financial Frontier site only publishes human-reviewed evidence, not synthetic results as market discoveries.

**No real historical L2 empirical result, model fit, calibrated probability, or trading edge follows from these code/tests.**
