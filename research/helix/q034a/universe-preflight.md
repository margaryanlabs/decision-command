# HELIX Q-034A — New Universe Validation preflight
Date: 2026-11-29. Status: PREFLIGHT ONLY / WAIT / NO EXECUTION.
Parent checkpoint observed via PR #965: fd9a081ecaf2da52cc07e9362d206890f80af7b3.
Q-033 historical Adaptive Direction Engine results reported in prior research conversation, not independently reproduced. Exact source and numeric regime thresholds not recovered. The older Q-021C blob 08830444c9ae30c3857ef9090e0912da853bc134 is NOT an acceptable substitute: it is restricted to BCH/DOGE/NEAR and predates the later regime rules.
## Selection
Purposive candidate basket chosen before inspecting evaluation-window returns: AAVE, ATOM, DOT, ETC, FIL, LTC, TRX, UNI, XLM (USDT perpetuals, Binance USD-M). Exclude previously identified research universe BTC, ETH, SOL, XRP, BNB, ADA, LINK, AVAX, BCH, DOGE, NEAR. Prior universe exclusions are limited to recovered records; verify against complete ledger before activation.
Eligibility fixed for this preflight: 31/31 contiguous UTC daily candles in December 2022, positive finite quote volume, median daily quote volume >= 10,000,000 USDT. Selection based on volume only; quote volume is a liquidity proxy, not execution depth. All eligible names retained; no performance-based selection or replacement.
Read-only Binance USD-M klines, interval 1d, start 1669852800000, end 1672531199999, limit 31. Results (median USDT daily quote volume):
| Symbol | Bars | Median quote volume |
|---|---:|---:|
| AAVEUSDT | 31 | 27324261.564 |
| ATOMUSDT | 31 | 53262145.82063 |
| DOTUSDT | 31 | 91669332.7217 |
| ETCUSDT | 31 | 127990948.62298 |
| FILUSDT | 31 | 71697959.4078 |
| LTCUSDT | 31 | 331952021.09318 |
| TRXUSDT | 31 | 51026416.02214 |
| UNIUSDT | 31 | 31645896.98 |
| XLMUSDT | 31 | 15710204.81364 |
279/279 daily bars checked for timestamp continuity and positive quote volume. 9/9 pass liquidity preflight. Full historical price and funding coverage, listing/delisting history, and absence of prior research exposure NOT verified. Selection is not a random sample of the historical exchange universe; survivorship and researcher-selection risk remain.
## Activation gates
1. Recover exact Q-033 executable, numeric thresholds, feature definitions, decision timing, sizing, controls, cost/funding accounting and artifact hashes. Record source hash before any evaluation-window inspection. Do not substitute or tune.
2. Confirm candidate basket against complete research ledger and validate pre-window warmup, uninterrupted closed-bar history, instrument specifications and settlement/funding completeness; report missing or delisted assets rather than silently replacing. 
3. Evaluate unchanged algorithm on 2023 separately and 2024 through latest complete UTC day as of 2026-11-29 (2026-11-28 inclusive), with original Q-033 windows if recoverable and documented; identical controls, cost assumptions, and timing for every eligible asset. Any protocol discrepancy must be resolved and frozen before running. Report per-asset net returns, costs, funding, trades, drawdown, control deltas, concentration and top-1/top-3 removal. No retuning or cherry-picking. Historical cross-asset validation is not prospective forward evidence.
4. Existing Q-026 prospective protocol remains inactive; this file does not authorize its data collection, paper orders, LIVE execution, production change, trading keys, billing, risk-firewall edits, or deploy.
No evaluation-window return data was queried for this preflight; no Q-034 alpha, profitability or trading acceptance claim. No runtime or full repository tests executed by this documentation-only change.
