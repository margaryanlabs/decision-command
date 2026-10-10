# Financial Frontier H019 — costed abstention vs forced hypothetical always-long

10 October 2026. Scientific status: DESCRIPTIVE ONLY / insufficient until observed data qualify.

## NO CLAIM OF REAL AVOIDED LOSSES

This is NOT a trading bot backtest or a finding of actual loss prevention. Real users may never have entered any trade. VETO/WAIT events are interpreted as CASH=0 in a frozen imaginary comparison against forced always-long at UTC closed-candle anchors. A recorded market candle close is not a quoted fill or an executable entry. BPS below are not real profits.

### Evidence inherited from H018
Public VETO journal: max 900 latest DECISION_CHANGED/SNAPSHOT_INITIAL events per BTC/ETH/SOL. Only if observed_at <= created_at <= hour anchor, publication lag <=120sec, source age <=30 minutes. No backdated publication or use of a target candle before its genuine close. Public 1h perpetual trade-candle data from existing Hyperliquid or Binance USD-M Academy ingress, on explicit click only. Study horizons fixed at 1h or non-overlapping 4h UTC blocks. One publication state per anchor; no intra-hour event treated as a separate trade.

At each eligible anchor t:
  gross hypothetical market long bps = 10000*(completed public close(t+h)/completed public close(t)-1)
  net hypothetical long bps = gross bps - assumed roundtrip friction
  cash minus hypothetical long = -net hypothetical long bps

WAIT and VETO stay flat in this *thought experiment*, but actual account orders, stop-loss policies, fees, funding, spreads, liquidity and user intent are unknown. ENTER_LONG and ENTER_SHORT are excluded from this binary state analysis, not converted into fake realized fills.

### Three frozen hypothetical friction profiles (never claim exchange fee schedule)

ROUNDTRIP_BPS = 2*(fee_per_side_bps + slippage_per_side_bps) + spread_roundtrip_bps + horizon_hours*funding_bps_per_hour

Profile ZERO: fee0, spread0, slippage0, funding0 -> cost 0 bps.
Profile ILLUSTRATIVE: fee5/side, spread2 roundtrip, slippage2/side, funding0.5 per hour -> 16.5 bps at 1h.
Profile STRESS: fee10/side, spread5 roundtrip, slippage5/side, funding2 per hour -> 37 bps at 1h.

The funding in this illustration is a fixed assumed positive cost to a long, not a measured historical funding amount. This is explicitly NOT actual Binance or Hyperliquid pricing.

### Falsifiable question and fixed negative controls

Examine whether the mean *gross* future LONG market movement after a published WAIT is greater than after a VETO. This is not evidence of causal risk reduction. Equal fixed costs CANCEL when subtracting the two group means. Report descriptively only if H018 is OBSERVED, >=20 WAIT anchors, >=20 VETO anchors and at least 7 distinct UTC days; otherwise hide this comparison.

Compare observed WAIT-minus-VETO conditional mean with two predefined circular rotations of labels by +7 and +19 eligible anchored observations, preserving labels' counts. This is NOT randomization inference, a p-value, or statistical significance, and serial regime correlations remain.

### Known limitations and H020

Even 30+ sample points and negative controls do not create an independent holdout or real saved capital. Correlated crypto assets, changing regime, publisher timebase, incomplete decision history, mid-price vs quote slippage, funding, fee tiers and actual market depth can overturn the finding. No p-hacking, parameter optimization, strategy promotion, portfolio authority or trade execution.

H020 must precommit an actual executable reference order policy, venue-specific fee+funding+spread timestamps, price/quote crossing, realistic liquidity, untouched chronological holdout, controlled regime replication and independent external review before anyone may claim tradeable economic value.

All H019 outputs come solely from existing H018 public observations and declared assumptions. No database migrations or exchange connections.
