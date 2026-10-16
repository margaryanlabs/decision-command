# Directional Paper Trading

This experimental branch adds paper-only LONG, SHORT and AUTO execution. It must not be deployed as a real-money execution engine. Historical long paper runs remain unchanged. Short positions are modeled as 1x isolated collateral, with reversed stop/target levels, entry/exit fees and observed-minute funding only. Market gaps, liquidation at an exchange, and real fills cannot be fully simulated.

Deployment order: review/tests → SQL migration on staging → Edge worker update → end-to-end owner and cross-account QA → verified production rollout. Do not enable live order permissions. Existing running paper experiments must not be reset.

Before rollout verify: unbroken old LONG logic, short P&L gains on falling price/losses on rising price, inverse stops and targets, bid L2 depth, owner isolation, stale quote blocking, no retroactive marks, 5% drawdown exit, missing worker heartbeat, and funding cost source labeling.

Readiness: paper research only. Not ready for real capital.

## Real-money architecture parity (not yet delivered by this PR)

The main VETO Python pipeline already has a different, deeper governed execution path:
`services/veto_intelligence/veto_intelligence/autonomy_execution_bridge.py`,
`execution_control.py`, and `paper_autonomy_bridge.py`.
The scheduled server Paper Lab remains a *separate* SQL MOMENTUM /
MEAN_REVERSION / BREAKOUT research engine. Adding bid-side short modeling does
NOT make its signals identical to the governed autonomy engine, and must not be
advertised as exact real-money behavior.

To achieve parity safely: generate a versioned, immutable normalized
`DecisionIntent` from the **same** governed strategy/portfolio/risk pipeline;
apply the same admission, sizing, route quality, drawdown/kill-switch and
reduce-only invariants to both; send the approved intent to a paper-only
execution adapter that never possesses live credentials. Store the full reason
chain with decision timestamp and observed data; independently reconcile
virtual fills, fees, funding and protective orders, and replay adverse
scenarios. Only then compare the paper ledger with a separately authorized
live adapter. No permission escalation from simulated to observed capital.

This branch is an interim **directional paper engine**, not that parity bridge.
