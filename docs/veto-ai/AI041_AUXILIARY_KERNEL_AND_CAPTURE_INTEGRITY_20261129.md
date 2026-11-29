# AI-041 — Real auxiliary kernel replay and live-capture readback

QA parent be56a977d900236a8916e447ca8b6325329620fc. No production deployment or trade, no approved-source substitution.

Actual Python regime.py (365c3bb014917092938e030f9e2ad97809b551e4) and challenge.py (2f74b7356ce2ee6eeb85a6aa0bb1f8d663d4c4de) copied from candidate and local Git hashes verified. Last 50 OHLCV rows per BTC/ETH/SOL from existing 300-candle Binance Spot archive (archive blob 4319e1f77acc23c548095ee482cd86a88a0a8132); compact numeric projection Git hash 07795ca2c1c06ff49da8ec9b479456dadfac53fd matched independently from archive and local data. Actual modules executed on two adjacent historical windows per symbol, six results. Local projection represents numeric OHLCV and reconstructed aligned timestamps only, not original transport bytes. The offline replay script docs/veto-ai/auxiliary_replay.py uses final 50 rows of the stored archive and is source-separated. Local execution used equivalent 50-row inputs, not full repository import. Four rejection checks: wrong venue, time gap, nonfinite price, unsupported symbol. All passed. No canonical evidence, Hypothesis Book or prospective outcome emitted.

| Symbol | UTC hour close | Trend | Structure | Volatility ratio | Challenge reason codes |
|---|---|---|---|---:|---|
| BTC | 03:00 | RANGE_LIKE | INSIDE_OR_EQUAL | 0.2731 | NO_VALIDATED_EDGE, TIMEFRAME_CONFLICT |
| BTC | 04:00 | MIXED | INSIDE_OR_EQUAL | 0.2712 | NO_VALIDATED_EDGE |
| ETH | 03:00 | MIXED | INSIDE_OR_EQUAL | 0.2581 | NO_VALIDATED_EDGE, TIMEFRAME_CONFLICT |
| ETH | 04:00 | MIXED | INSIDE_OR_EQUAL | 0.2585 | NO_VALIDATED_EDGE |
| SOL | 03:00 | MIXED | LOWER_HIGH_LOWER_LOW | 0.4059 | NO_VALIDATED_EDGE |
| SOL | 04:00 | MIXED | LOWER_HIGH_LOWER_LOW | 0.4100 | NO_VALIDATED_EDGE |

All six WAIT; no probability or EV. 2026-11-29; no causal attribution. Reproduce with PYTHONPATH=services/veto_research python docs/veto-ai/auxiliary_replay.py docs/veto-ai/evidence/20261129_BINANCE_SPOT_AUXILIARY_CLOSED_BARS.json.

Current capture integrity: original live sequence verifier recomputed base/derived facts but only checked memory lineage fields and retrieved artifact. New helper verifies exact stored canonical bytes and SHA, rechecks prior artifact SHA and identity, recomputes entire memory and comparison using already replayed prior and publication time, rejects mismatch. Main also requires current ingestion <= completion. Six focused local tests passed (0.005s) with mock lifecycle functions and local object store; selected exact helper blob 0a28577a91706067c713c4e77fd7fab00de4d858, test blob 29d5da99d5292e5940901d4709d52c292c08a149. Added new suite to existing offline runner. Full main/worker, actual Financial Memory recomputation integration, first/second live capture and DB not run. Direct DNS and web access to Binance.US failed; no canonical source receipt. QA branch only. HOLD.
