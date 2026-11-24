# VETO Global integration on HELIX V245

The candidate keeps production release `bbbc71b97e52711be469116106be5eac0136ceed` intact. It joins the tested Global research baseline (#935), Treasury Rates and dynamic EDGAR issuer search (#939), and the controlled market-data gateway (#931). The original release and parallel branch histories are retained.

## Delivered

- Treasury Rates is a public read-only surface connected to Markets and World Macro. It reads the official daily U.S. Treasury par-rate curve.
- Invest resolves the requested ticker to its SEC CIK and displays annual filings through the existing Invest and valuation workflow.
- The server gateway uses the same sequence-checked Binance Spot snapshot and updates as the direct client. It carries the existing USD-M split, Kraken CRC32, and exact OKX contract-unit checks. Reconnects discard old observations. Replay captures buckets of elapsed time rather than the last consecutive high-frequency updates.
- Scalp can use the gateway through the existing client flag. The existing approval and server enable flags control exposure. Charts, HELIX, auth, billing and execution keep their existing entry points.
- The candidate build gate now includes Treasury, SEC issuer discovery, Invest, Portfolio what-if, IPO and the gateway.

## Production and next work

Use the existing Render LABS release process only after a hosted build and routes have been verified. Read-only spot data and Treasury are distinct from paid equity/FX terminal coverage. Live account/Bybit exercise, durable depth replay, the portfolio ledger and performance engine, IPO listing lifecycle, additional brokers and unified decision journal remain separate requirements. Keep feature availability explicit when provider or venue connectivity is unavailable.
