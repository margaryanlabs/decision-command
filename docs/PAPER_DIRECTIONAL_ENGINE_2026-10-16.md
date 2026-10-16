# Directional Paper Trading

This experimental branch adds paper-only LONG, SHORT and AUTO execution. It must not be deployed as a real-money execution engine. Historical long paper runs remain unchanged. Short positions are modeled as 1x isolated collateral, with reversed stop/target levels, entry/exit fees and observed-minute funding only. Market gaps, liquidation at an exchange, and real fills cannot be fully simulated.

Deployment order: review/tests → SQL migration on staging → Edge worker update → end-to-end owner and cross-account QA → verified production rollout. Do not enable live order permissions. Existing running paper experiments must not be reset.

Before rollout verify: unbroken old LONG logic, short P&L gains on falling price/losses on rising price, inverse stops and targets, bid L2 depth, owner isolation, stale quote blocking, no retroactive marks, 5% drawdown exit, missing worker heartbeat, and funding cost source labeling.

Readiness: paper research only. Not ready for real capital.
