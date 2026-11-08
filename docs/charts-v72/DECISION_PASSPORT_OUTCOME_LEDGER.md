# VETO Charts V72 — Research Decision Passport + Prospective Outcome Observations

Stacked on V71 PR #748. Source-only and intentionally isolated from production, orders, Supabase, paid APIs and Decision Engine authority.

## What is implemented
- An additional bilingual RU/EN panel at **VETO LIVE → Контекст / Context**, before the existing V56 Decision Evidence Chain; current chart, touch interactions and market data are not modified.
- Pure fail-closed research passport bound to **the same selected Hyperliquid perpetual instrument**, confirmed LIVE VETO NOW closed-candle snapshot, current V55 executions vs L2 comparison, and V71 3-snapshot visible liquidity observation.
- Explicit source-state reasons for Replay, off-market instrument, unverified or stale candles, missing L2, missing trades, and flow/book divergence. Verified market context is never confused with a trade entry or Decision Engine vote.
- Visible **decisionEngine: NOT_CONNECTED; tradeAuthorized: false; projectedReturn: null; backtested: false**. Price boundary is *conditional* VETO NOW research context, not an entry/stop, target or validated prediction.
- Optional human-triggered **Record observation**: at most one record per closed candle, maximum twelve records for the currently open tab. Only a fresh LIVE passport and an exact current closed source candle can be captured.
- Future outcome is a **purely descriptive four-closed-candle price move**, not strategy P&L or accuracy. No trade side, hypothetical fill, win rate, wallet state or auto-signals are recorded.
- The anchor includes a fingerprint of the source OHLCV/trades bar. If data change, contain duplicates, lose a bar or cannot produce four contiguous future closed candles, the result is invalidated or withheld. Future candles cannot settle an observation until their close time is truly in the past.
- Browser session records deliberately disappear after refresh. Switching instrument, interval, quote, disabling LIVE or Replay resets the history; there is **no cross-session or server ledger yet**. Historical Replay does **not** create prospective records.
- The existing public V56 read-only VETO pipeline chain is left intact; no new backend API or change in engine authority. This is not a completed integration to the institutional Decision Engine.

## Source facts / boundaries
- Chart source: previously verified Hyperliquid candleSnapshot, current as-of latest CLOSED candle.
- Live flow: existing V55 public WebSocket execution classification and V71 current L2 from Hyperliquid only.
- Market label: source must match exact symbol + quote + perpetual; spot, mismatched and stale data are WITHHELD.
- Conditional boundary: reused from validated VETO NOW; it requires future two-close confirmation.
- Engine: NOT CONNECTED here; separate V56 health receipt does not imply a favorable trading decision or a prediction.
- No personal positions, transactions, balance, funding from licensed venues or claimed strategy performance.

## Manual acceptance criteria
1. Fresh BTC perpetual chart, 3 valid current L2 snapshots and enough trade prints: V72 shows OBSERVED CONTEXT, not BUY/SELL. Review visible data/time.
2. Press Record observation: exactly one point-in-time receipt. No duplicate on same candle.
3. Feed drops, chart source expires or Replay enabled: passport changes to WITHHELD, Record disabled; no stale context. Clearing history on identity change is intentional.
4. When four genuinely new CLOSED contiguous 4h bars have arrived, the receipt displays observed price movement with settlement time. No trading P&L, simulated fills or success rate.
5. Supply source revisions, gapped or duplicate bars: previously captured receipt becomes INVALIDATED, never silently re-scored.
6. 390px / 1440px, RU/EN, dark/light and reduced-motion: no body overflow, chart overlay collision or touch regression.

## Test / release commands
Run on an exact branch SHA with Node supporting `--experimental-strip-types`:
```sh
npm run test:charts-decision-passport-v72
npm run typecheck:charts
npm run typecheck
npm run build:charts-render
# Linux with Playwright Chromium dependencies:
npm run test:charts-decision-passport-browser-v72
npm run qa:charts:review-browser
npm run qa:charts:production
```

These tests are source code; they do not constitute proof of successful execution or a production release. Prior Vercel quota, Linux Chromium dependencies and CI startup issues must be resolved. Keep the stacked PR as **Draft** until exact-SHA QA and physical Android checks succeed.

## What remains before premium monetization
- Separate immutable, server-attested, prospective research receipt ledger with deduplication, tamper-evident timestamps, multiple observers, versioned schema and privacy model; this V72 tab-local ledger is not an audit-grade service.
- Secure read-only, versioned integration to the actual VETO Intelligence Decision Engine, clearly distinguishing operational health from research hypotheses and risk authority.
- Empirical out-of-sample validation and realistic trading cost modeling before any claim about signal reliability, win rates or edge.
- Entitlements, billing, licensed multivenue feeds, availability and storage only after separate product/infrastructure/security reviews.

**Product promise today:** explain verifiable market conditions, explicitly withhold when they are not verified, and record genuine prospective chart observations for later factual comparison — nothing more.
