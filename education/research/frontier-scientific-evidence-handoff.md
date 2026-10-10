# VETO Academy ↔ Margaryan Labs Financial Frontier
## Scientific evidence handoff v1 · October 2026

**Status: implemented local, read-only research-packet exchange. NOT a backend connection, VETO trade engine integration, or autonomous laboratory ingestion service.**

This handoff lets a learner/researcher use the Quantitative Lab 010 protocol with more than synthetic or locally uploaded CSV data, export an inspectable research packet, and import it later for a quarantined mathematical replay. It is an **evidence-review candidate**, not a trading instruction.

### Data entry routes available

| Entry | Data provenance | Transport | Limit | What this proves |
| --- | --- | --- | --- | --- |
| Synthetic demo | Programmatically generated close-only synthetic data | local JS | 480 daily bars | Only the math and UX are reproducible |
| Local CSV | User-supplied, unverified close-only data | local browser File API | 140–5000 uniformly spaced UTC bars, max 2 MB | Syntax, time-step regularity and mathematical consistency; not origin |
| Hyperliquid | Public BTC/ETH/SOL perpetual trade-candle history | Existing user-triggered public candle data loader | last ~500 1h bars requested | A public API returned an apparently valid series; source signatures are not independently verified |
| Binance USDⓈ-M | Public BTCUSDT/ETHUSDT/SOLUSDT USDⓈ-M perpetual trade candles | Existing user-triggered Binance historical loader | 4320 completed 1h bars, 5 sequential bounded GETs | A venue API supplied internally consistent timestamps and OHLCV; not a fill-price attestation |
| Replayed review packet | File previously exported locally | Local JSON import and SHA-256 | ≤600KB | Byte-for-byte integrity relative to included digest AND recomputation; not independent venue provenance |

Source implementations reused, NOT duplicated:
- `src/data/market/academy-public-history.ts`
- `src/data/market/academy-binance-history.ts`
- `src/domain/education/market-history-normalization.ts`

Quant mathematical engine, unchanged:
- `src/domain/education/quant-volatility-protocol.ts`

Packet implementation:
- `src/domain/education/frontier-evidence-packet.ts`

### Dataset boundaries

Hyperliquid and Binance are separate exchange and contract conventions. Their price series MUST NOT be merged or compared as identical executable instruments. Both are perpetual *trade-candle close* records rather than mark price, order-book liquidity, complete funding, brokerage P&L or reliable liquidation prices. API access may be blocked by CORS, regional policies, rate limits or network conditions. Failed retrieval surfaces an error and **never generates substitute prices under a real-venue label**.

A user selects the exchange, coin, and explicitly requests the data. No keys, exchange balances, user transactions, private portfolio data, or VETO trading service are touched. The existing normalization rejects missing/duplicate/out-of-order, malformed, stale or incomplete candlesticks. Lab 010 further rejects irregular time cadence and non-positive prices.

### Handoff packet v1 contract

`createFrontierEvidencePacket(series, lookback, createdAt?)` calculates the fixed Lab 010 result and exports:

- `schemaVersion: 1` and versioned protocol identity;
- explicit `hypothesisId: ACADEMY-Q010-TRAILING-VOL-NEXT-ABS-RETURN`;
- source **claims** (venue, coin, timestamp etc) with `sourceAuthenticated: false`;
- every original time/close pair, chronological split and chosen lookback 10/20/40;
- model output and conditions: 60% train threshold, OOS mean next absolute return, optional exploratory block-bootstrap range, `NOT_STATISTICALLY_VALIDATED`;
- fail-closed `reviewPolicy`: `status: QUARANTINED_RESEARCH_ONLY`, `autoPromotion: false`, `canTrade: false`, `reviewRequired: true`;
- checksum SHA-256 over deterministic JSON payload (local integrity only).

`inspectFrontierEvidencePacket(raw)` enforces schema, protocol, digest, exact observation bounds, governance flags, correct times and prices, recomputes the **entire** math and compares the expected summary. Any mismatch rejects the packet. **A valid digest cannot prove independent originality** because any person who changes the data can recalculate SHA-256. For this reason the importer deliberately converts even a claimed official exchange source to `kind: uploaded`, with label `REPLAYED · UNVERIFIED LOCAL SOURCE`.

### Research approval gate — intentionally NOT implemented

Export and import are local browser actions, not an actual cross-app authenticated research transfer. There is **no server-side ingestion**, **no background watch**, **no automatic acceptance into Financial Frontier**, **no model retraining**, **no VETO Decision Command strategy activation**, **no capital allocation** and **no order execution**.

Before future authentic handoff between the separate Financial Frontier repository/branch and VETO:
1. agree a reviewed, versioned, restricted schema and source dataset contract;
2. independently capture provider timestamps, contractual instrument identities, sources/licences and byte-level provenance;
3. provide independent OOS datasets and preregister every attempted hypothesis;
4. review leakage, dependence-aware uncertainty, multiple testing, regime sensitivity and execution assumptions;
5. require human accountable sign-off and independent review of all evidence;
6. maintain a strict one-way separation from portfolio/bot execution; a different explicit engineering change and normal safety authority would be needed for any live trading path.

**Publication language:** “A deterministic, inspectable research experiment and quarantined research packet exist.” Do not call it a scientific discovery, independent validation, alpha, market prediction, autonomous integration or approval to trade.

### QA

- `tests/academy-frontier-evidence-packet.test.mjs` covers provenance downgrade of genuine public-venue metadata, SHA mismatch, re-signed wrong results, re-signed attempts to enable trading, malformed irregular series and replay determinism.
- Existing `tests/academy-quant-volatility.test.mjs`, public venue and Binance history suites remain required via `npm run test:academy`.
- TypeScript/prebuild, narrow mobile/Fold, desktop, actual live public-provider access, geo-block error states and assistive technology must be checked separately. Successful Vercel builds do not prove visual correctness or API availability from every region.
