# Q044B — CORE + SENTINEL evidence seam (research / HOLD)

Continue #1062. Upstream pinned sources:
- SENTINEL #1061 commit 91184bf63fe7cd5630cd1e16cc79c1ed2dd3f359, src/domain/veto-sentinel-release.mjs, blob b9c52369ff391c3d4a8af270bc3f32fc345e7ea3.
- CORE #1019 commit a640a6d10fc9099665e8e04a6d3caec1814ecbe0, services/veto_intelligence/veto_intelligence/historical.py, blob 7eed0c47ca4b95268663ece5e74fa4837a9abcc8.

The JS seam invokes existing helixRiskReference supplied by a pinned checkout; the Python adapter invokes existing ReplayEvidence / ReplayDecisionInput with require_verified_availability=True. It does not duplicate a systemic score, assign a side or grant trading admission. Cross-check exact scope, actor/session/strategy, evidence ID set, observation and admission maxima, bounded age and source clocks. Missing publication, stale records or unknown upstream returns WAIT. A successful structural check still returns WAIT and sourceAuthentication NOT_ATTESTED.

Verification: 25 JS assertions executed against GitHub readback fusion source and the pinned upstream SENTINEL function, using a synthetic CORE envelope; JS isolate, not native CI. 15 native Python 3.13.5 assertions executed against byte-matching CORE historical.py (Git blob verified) and adapter (blob 19e118a3e69cc0a3fd2ac9b95e84d943b852b949), using a minimal canonical.NormalizedObservation import stub; test blob c3addd226a0c50a72a501c9430ea79177d7a3a72 verified after commit. This is not a full CORE package or end-to-end JS/Python deployment test. Q044A's earlier 16 checks were not rerun in this tranche.

Reproduce in separate pinned worktrees:
- node research/helix/q044b/fusion.test.mjs /absolute/path/to/sentinel/src/domain/veto-sentinel-release.mjs
- PYTHONPATH=/absolute/path/to/core/services/veto_intelligence python research/helix/q044b/test_core_clock_adapter.py

The host must actually verify the loaded module commits; a constant in a receipt is not authentication. Trusted archive binding of evidence IDs to content digests, source publication evidence, source rights, authentic identity and end-to-end transport remain blockers. The earlier Dec 3–5 assumed-lag dataset cannot pass verified-publication admission merely by adding timestamps. No new P&L, no predictive claims, no live or paper authority. Existing HELIX execution rules and production untouched. Next: Q044C early regime diagnostic with independent holdout protocol, before any candidate trades.
