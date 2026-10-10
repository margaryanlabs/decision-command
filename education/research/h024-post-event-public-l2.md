# Financial Frontier H024 — Post-event public L2 orderbook witness

Registered 11 October 2026. Scientific research, NOT capital deployment.

## Precise epistemic boundary

H021 already records **newly published** BTC/ETH/SOL transitions by DB-clock before their future 60m outcome. The H024 opt-in process, within the existing intelligence Railway service (no new paid service), takes *fresh public Binance USDⓈ-M and Hyperliquid perpetual orderbook snapshots* **AFTER** the published transition, within **5 to 180 seconds**, and stores a hashed DB-stamped raw public API response.

This is distinct from H022/H023, which measure a separately registered BTC **spot 1h volatility** hypothesis using OKX/Coinbase public candles. H023 is not an attestation of H021. H024 is similarly **not an external cryptographic signature**; a public provider response can be changed by a compromised worker and a hash only proves bytes at database insertion, not external identity. Quote-side orderbook liquidity is not an executable fill, and time delays make these **post-event** rather than exact-decision snapshots.

## Frozen prospective capture rules

- Source protocol `VETO-H024-POST-EVENT-PUBLIC-L2-V1`, DB-clock registration and `first_eligible_created_at = registered_at + 2 minutes`. Historical H021 receipts NEVER imported.
- Fixed instruments `BTC ETH SOL`. Both venues are public, source-enforced allowlisted hosts and API endpoints; no credentials/authenticated order APIs.
- One immutable quote receipt per **H021 proof ID and venue**, never replacing missing outcomes with cached values.
- Binance `GET https://fapi.binance.com/fapi/v1/depth?symbol=BTCUSDT&limit=5` (for ETH or SOL use asset USDT), source transaction time `T`, top bid/ask price and quantity.
- Hyperliquid `POST https://api.hyperliquid.xyz/info` body `{"type":"l2Book","coin":"BTC"}`. Explicit source `time`, `levels[0][0]` best bid, `levels[1][0]` best ask.
- Source clock within **15s** of receiver database clock and after the H021 published event; immutable DB receipt within **180s** after H021 publication, with >=5s lag. One bounded provider response ≤40KB. Original provider JSON stored, SHA256 recomputed by database, bid/ask extracted again by database and checked against stored top book and derived midpoint-relative spread bps.
- Captured `bid_price,ask_price, bid_quantity,ask_quantity, spread_bps, provider_time, captured_at`; no fees, fill model, margin, funding rate, slippage on actual size, real PnL or orders.
- Source failure, geoblocking, stale/missing timestamp, crossed spread, missing sides, deadline overshoot, invalid raw data fail closed to **missing**.
- Worker opt-in only: `VETO_RESEARCH_H024_QUOTE_ENABLED=1` with a dedicated 1-connection async pool, nonblocking independent task in existing registry process. Default disabled.
- Raw public API quotes in `public.veto_research_h024_quote` are read-only to public anon/authenticated with RLS. Only privileged worker INSERT; permanently forbidden UPDATE/DELETE. The future protocol also permanently forbids amendment or deletion.
- H024 UI is downstream of H021's receipt-based registry and displays verified counts, quote spreads, provider vs DB timestamps, missingness and per-source sample counts. **NO BUY/SELL recommendation or trading authority**. No generated synthetic market results.

## H025 admission gates

Before any economic comparison, independent quote-only recording must reach a prespecified sufficient period, independent timestamped venue source robustness, size-aware orderbook impact, actual funding and fee schedules, execution reference policy, controlled confounder matching, and an untouched out-of-time test. Snapshot spread is **not** a complete roundtrip transaction cost.

Source documentation: Binance USDⓈ-M futures order book API and Hyperliquid info l2Book (the two public endpoint contracts verified against documentation in October 2026).
