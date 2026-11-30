# EYE-004 — Source registry and provenance recovery

Scope: existing Eye Lite context ingestion, no new providers or paid resources. Candidate only, not live acceptance.

## Active adapter inventory (code inspected, endpoint reachability unverified)
GDELT discovery index; RSS: CoinDesk, BBC Business, Federal Reserve, BLS CPI, BLS Employment, BLS PPI, ForkLog, Central Bank of Russia, Vedomosti Global and Markets; Bluesky public search; Alternative.me crypto Fear & Greed. X is explicitly not connected. "Active" here means configured adapter, not a successful request.

Per-adapter receipt: stable registry ID, source classification, startedAt, checkedAt, acceptedCount (before global merge; null on failure), READY / EMPTY / UNAVAILABLE and REVIEW_REQUIRED licensing. Successful transport is not independent verification of a claim or legal approval. Snapshot asOf is now collection completion, collectionStartedAt preserves start; news ingestedAt is receipt completion, not event time or publisher time. Existing publisher and index clocks remain separate; event occurrence is unknown unless a future evidence layer establishes it. Atom updated-only records are excluded rather than relabelled as original publication. URL fragments are ignored when deduplicating across adapters; publisher timestamp preferred over GDELT first-seen for matching URL. No invented values, full-text archival or new AI training pipeline.

## Broader source network (next audit, not part of 13 receipts)
Existing release code and prior #957/#958 records identify World Bank WDI, US Treasury, ECB FX reference, EIA via FRED, SEC EDGAR and conditional Twelve Data ETF adapters; BLS official statistics/calendar; NASA EONET, USGS and official policy bulletins in the globe; Hyperliquid venue-specific observations. These have separate routes and validation contracts; do not count them as verified by the new context ledger. Reuse these adapters before creating new ones.
Pending inventory: IMF, BIS, BEA, Eurostat, OECD, additional central banks, direct EIA and prediction-market feeds. Confirm API terms, attribution, redistribution, storage, revision semantics, model-use rights and commercial eligibility individually. No new source enabled and no legal approvals asserted. No provider-wide reliability score or global risk score.
 
## Acceptance
Unit fixtures cover receipt success/empty/failure, duplicate IDs, future timestamps, incorrect licensing claims, inconsistent counts, and updated-only Atom. Existing browser gate and real-source probe remain required. Validate per-provider endpoint receipts on exact SHA, compare partial failure with aggregate news status, verify source inspector in RU/EN and themes; ensure source failure never becomes fabricated observations. Existing QA branch/build configuration remains blocked; no production changes.
