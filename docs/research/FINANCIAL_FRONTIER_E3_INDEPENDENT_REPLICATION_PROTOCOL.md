# Financial Frontier — E3 Independent Market Discovery Protocol

Status: PROPOSED / NOT EXECUTED. Date: 2026-10-10. Research only; no trading authority.

## Purpose
Independently test whether order-book liquidity and aggressive order flow provide incremental, stable forecasting information beyond volatility clustering, using previously unseen market data. E2A is exploratory and cannot be treated as confirmed discovery.

## Admission gates
1. Dataset license explicitly permits the proposed research and redistribution of derived metrics; record source, instrument, venue, contract, time range, access date, license text/version and raw file SHA256. Unknown license = STOP.
2. Full L2 reconstruction must have sequence IDs, snapshot/delta alignment, no unaccounted gaps, crossed-book checks, timestamps and deterministic replay. OB200/OB500 catalogs alone do not prove full L2 continuity. Missing sequence continuity = STOP.
3. Freeze hypotheses, features, thresholds, code commit, models and primary metrics before obtaining the final confirmation window. Register all attempted hypotheses and negative outcomes.
4. Use nonoverlapping chronological development, validation, embargo and sealed OOS periods; confirmation from a separate later period and preferably independent venue. No tuning after OOS access.
5. Benchmark against unconditional event rate, lagged realized volatility, time-of-day and simple autoregressive baselines; use calibration, Brier/log loss, paired uncertainty with dependence-aware block bootstrap and predeclared multiplicity correction.
6. Report performance by asset, venue, volatility regime and time period; test transaction costs and slippage only if discussing tradability. Predictive significance is not trading profitability.
7. Independent reviewer reruns from raw bytes and frozen commit, verifies checksums, license and protocol; publish machine-readable evidence passport including failures.

## Falsification conditions
- Incremental OOS skill is zero or negative against the strongest predeclared baseline.
- Results reverse across time or venues, fail dependence-aware confidence bounds or disappear after correcting multiple comparisons.
- Feature construction leaks future information, or L2 reconstruction fails sequence checks.
- Researcher has accessed/reused sealed holdout for model selection.

## Evidence ledger status
E3: DESIGN ONLY. Verified discoveries: 0. Independent replication: NOT DONE. Licensed full L2: NOT VERIFIED. Continuous order-book reconstruction: NOT VERIFIED. OOS result: NONE.

## Next implementation
Build a local-only ingestion validator and signed/hashed acquisition manifest, then a deterministic replay test suite on deliberately broken synthetic order-book sequences. Synthetic fixtures validate engineering only, never market alpha. Only after a licensed complete historical dataset passes these gates should real E3 evaluation begin.

## Governance
No merge, production deployment, live execution, automatic publication or scientific-status promotion from this proposal. Public scientific evidence ledger may be updated with a new result only after independent replication and review.
