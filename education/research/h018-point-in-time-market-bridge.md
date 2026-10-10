# Financial Frontier H018 — fixed UTC decision/market observation protocol

Date: 2026-10-10 · Margaryan Labs · Status: RESEARCH / NOT A VERIFIED TRADING EDGE

## Question

After VETO publishes a real market decision, what price movement is subsequently observed in a **separate, public perpetual exchange trade-candle series**? Test the temporal data bridge and show conditional descriptive statistics WITHOUT asserting that VETO won, protected a position, or generated executable profit.

## Sources and access

1. `public.veto_live_decision_history`, select public-RLS rows per asset, `event_kind in (DECISION_CHANGED,SNAPSHOT_INITIAL)`, order by `created_at DESC`, limit **900**; select `proof_slug, symbol, observed_at, created_at, decision, event_kind, market_state, summary_code`. No secrets/private users.
2. Existing VETO Academy public market loaders, **on user click only**:
  - Hyperliquid `fetchAcademyPublicHistory` last ~500 1h perpetual trade-candles.
  - Binance USDⓈ-M `fetchBinanceAcademyHistory` last 4,320 1h perpetual trade-candles over five pages.
   Normalized market series requires coherent positive OHLCV, strict contiguous completed 1h bars, and max ~3h staleness. Venue may reject geographic/CORS/429 queries. On failure **do not substitute synthetic data**.
3. Assets: BTC, ETH, SOL only. Do not pool venue returns and do not treat Hyperliquid BTC perpetual close as Binance USDT perpetual executable fill.

## Fixed, no-lookahead join

- UTC `t` = exact 1h boundary at a **completed** market-candle close.
- For each `t`, locate the latest, chronologically previously **published** decision event, `created_at <= t`; require `observed_at <= created_at` and publication lag ≤120 seconds. Source evidence is never allowed to be backfilled after t.
- Require event age `t - created_at <= 30 minutes`; otherwise **exclude** rather than carrying stale decisions across time.
- At time t, reference completed candle close `P_t`. Future outcome `P_(t+h)` must already be a separately completed actual candle by query execution time. `h ∈ {1 hour,4 hours}`.
- For h=4h, restrict anchors to UTC 0,4,8,12,16,20 hour boundaries; no within-asset overlap of target price intervals. For h=1h all hourly anchors are inherently non-overlapping.
- Target `10000 × (P_(t+h)/P_t-1)` bps = **directional market movement under a hypothetical always-long benchmark**, not portfolio PnL.
- Only one anchor per hour, even if 100 decision events were published. Preserve original proof slug for review.
- Summary group by exact published state `WAIT, VETO, ENTER_LONG, ENTER_SHORT`; count, mean, median and positive market-direction share. No statistical significance claim.
- State OBSERVED requires ≥30 eligible, fixed-time anchors with ≥2 distinct states; otherwise INSUFFICIENT. OBSERVED means enough descriptive records only, *not validated alpha*.
- Export JSON with observations, source, timestamps, fixed rules and limitations. No user-private trading state or automatic execution.

## Scientific limits / next gate

- Classification of a state by recent published event does NOT verify model-version provenance, independent data feeds, or complete admission to executable trading. RLS publication can diverge from operator authority.
- Price closes are not executable at instant t; publication timing, spread, slippage, funding, borrow, maker/taker fees, liquidity, market and venue differences are unmodeled.
- Cohorts can reflect market conditions and repeated decisions; one hourly anchor removes intrahour duplication but does **not** yield independent returns or market regimes.
- Selecting h or comparing best state after the fact is exploration and introduces hindsight; do not rebrand descriptive market bps into causal avoided-loss or win rate. Holdout must be independently frozen before any hypothesis validation.
- Current 900 newest journal rows may cover only a fraction of the 500h/4320h price dataset. Include true publication range and capped sample. No extrapolation to full exchange history.
- For economically defensible H019, capture point-in-time model/safety decision records and per-venue historical spreads/funding/fees, define a fixed benchmark at t, embargo serial dependence, precommit the strategy and run independent out-of-time validation.

No changes in this research page grant execution, risk, or model promotion authority. Tests use fake market candles **only inside deterministic unit tests**, never as actual UI evidence.
