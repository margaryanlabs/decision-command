# VETO Financial Frontier — H017 Transition Source Attribution
Date: 2026-10-10 (UTC) · Research-only; read-only public decision journal.

## Question
Are the rapid WAIT→VETO→WAIT transitions driven mostly by the canonical market-safety gate, missing-data status, market-state VETO, or admission logic? Can we distinguish a public *effective policy verdict* from the raw Market Safety verdict?

### Authoritative first-party evidence
Production DB: `public.veto_live_decision_history`, `symbol='BTC'`, last **200** `DECISION_CHANGED` events (not trades). The following result is a contemporaneous direct SQL inspection (Oct 10) and NOT a statistical claim across all dates:

```sql
WITH sample AS (
 SELECT observed_at,decision,previous_decision,market_state,safety_verdict,summary_code
 FROM public.veto_live_decision_history
 WHERE symbol='BTC' AND event_kind='DECISION_CHANGED'
 ORDER BY observed_at DESC LIMIT 200
)
SELECT decision,previous_decision,market_state,safety_verdict,summary_code,COUNT(*) n
FROM sample GROUP BY 1,2,3,4,5 ORDER BY n DESC;
```

Observed most common rows:
- WAIT→VETO; `MARKET_SAFETY_BLOCK`, market_state WAIT, published safety_verdict VETO: **81**.
- VETO→WAIT; `MARKET_STATE_WAIT`, market_state WAIT, **published** safety_verdict VETO: **49**.
- VETO→WAIT; `MARKET_STATE_OBSERVE`, market_state OBSERVE, published safety_verdict CAUTION: **42**.
- WAIT→VETO; `MARKET_STATE_VETO`: **8**.
- WAIT→VETO; `MARKET_STATE_NO_DATA`: **5**.
- WAIT→VETO; `MARKET_SAFETY_BLOCK` with market_state VETO: **4**; with market_state OBSERVE / HIGH_RISK: **2**.
- Additional 9 VETO→WAIT cases when state READY (6 INCOMPLETE_INDEPENDENT_EVIDENCE, 2 EDGE_DOES_NOT_CLEAR..., 1 CAUTION).

Thus **100 VETO starts**, of which 87 `MARKET_SAFETY_BLOCK`, 8 `MARKET_STATE_VETO` and 5 `MARKET_STATE_NO_DATA`, and **100 returns to WAIT** in this 200-event window. These are repeated operational observations, not independent market episodes. The 49 `WAIT + effective safety VETO` pairs are **not** proof of unsafe execution or safety-rule bypasses.

### Exact publisher mechanics to audit
In `services/veto_intelligence/veto_intelligence/live_proof_publisher.py`:
- `_effective_safety_verdict(raw_verdict, market_state)` returns `VETO` for market state `WAIT` — a **derived** value rather than the raw safety engine verdict.
- `load_canonical_live_snapshot` can emit the public decision `WAIT` for market state `WAIT/OBSERVE`; separately sets `safety_verdict=effective_safety`.
- Therefore a WAIT with safety_verdict VETO in the history is semantically possible without any blocked trade or admission-bypass claim.
- This is a **telemetry labeling ambiguity**. A causal upstream explanation requires raw safety-event time, gate snapshot, independent feature quality and publisher provenance; not provided by this H017 projection.

### H017 shipped contract
- Fixed per-symbol latest 200 decision changes; 10 allowlisted assets; `anon` RLS reads only. No privileged or user-private rows.
- Explicit reason-code counts for VETO onset, restoration-state counts, and exact adjacent transition pair matching. Boundaries, UTC timestamps, source status and truncation displayed.
- A source context warning separates **effective policy** from **raw provider safety**.
- Deep links to immutable proof pages; exportable aggregate JSON *without* secrets/raw exchange data/user positions; no data writes.
- Label numbers as bounded descriptive software telemetry, not win rate, trading alpha, or causal discovery.

### Follow-up (not implemented)
Only after a bitemporal, licensed point-in-time join between decision event, market-state/safety raw snapshots, exchange price, funding and slippage may H018 test whether WAIT/VETO improves risk-adjusted execution outcomes. Freeze pre-registration, de-overlap consecutive transitions, and embargo holdouts. Reject any feature known only after the decision.

### Falsifiability
H017 would disconfirm the proposed telemetry explanation if direct raw-safety-event and publisher lineage shows an unexpected hard-risk veto at the same time as a permissive capital/execution approval, or if source timestamps are not causally ordered. Public evidence here alone does not establish such a failure.
