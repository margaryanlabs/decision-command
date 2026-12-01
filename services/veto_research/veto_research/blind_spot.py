"""ADV-003: research-only blind spot inventory over existing VETO calculations.

Internal adapter: caller must supply a replay-verified market brief and contexts.
This module checks contracts, not raw-source authenticity or user behavior.
Never expose it directly to untrusted request payloads.
"""
from math import isfinite
from . import challenge, financial_reasoning, reasoning_context

VERSION = "blind-spot-v1"
CHECKS = (
    "TIMEFRAME", "REGIME", "VOLATILITY", "LIQUIDITY", "FUNDING", "OPEN_INTEREST",
    "CORRELATION", "MACRO", "CONCENTRATION", "SLIPPAGE", "TRANSACTION_COSTS",
    "RISK_MANDATE", "ASSUMPTIONS", "HISTORICAL_FAILURE", "EVIDENCE",
)


def analyze(brief, as_of_ms, *, considered=None):
    """Inventory gaps and descriptive disagreement; no trading recommendation.

    considered is an optional explicit list of factors acknowledged by the user;
    lack of acknowledgement is not evidence of neglect or a psychological trait.
    """
    if considered is not None and (not isinstance(considered, (list, tuple))
            or any(not isinstance(c, str) or c not in CHECKS for c in considered)
            or len(set(considered)) != len(considered)):
        raise ValueError("invalid considered factors")
    base = challenge.evaluate(brief)
    result = financial_reasoning.synthesize(brief, as_of_ms)
    eid = result["evidence_id"]
    if base["evidence_id"] != eid:
        raise ValueError("inconsistent challenge anchor")
    rows = []

    def add(check, state, evidence, why, alternative, next_check):
        rows.append({"check": check, "state": state, "evidence_ids": list(dict.fromkeys(evidence)),
                     "acknowledgement": "UNKNOWN" if considered is None else
                         "ACKNOWLEDGED" if check in considered else "NOT_DECLARED",
                     "why": why, "alternative": alternative, "next_check": next_check})

    conflicts = result["contradictions"]
    tf = [x for x in conflicts if x in ("FOUR_HOUR_VS_DAILY", "HOURLY_VS_DAILY")]
    add("TIMEFRAME", "OBSERVED_DISAGREEMENT" if tf else "NO_DISAGREEMENT", [eid],
        ", ".join(tf) if tf else "Checked return directions do not disagree.",
        "Different horizons can reflect different market behavior; alignment is not edge.",
        "Reassess after the next closed observation.")
    regime = result["facts"].get("regime")
    add("REGIME", "OBSERVED_DISAGREEMENT" if "REGIME_VS_DAILY" in conflicts else
        "CONTEXT_ONLY" if regime else "MISSING_CONTEXT", [eid] if regime else [],
        "Regime and daily direction disagree." if "REGIME_VS_DAILY" in conflicts else
        "Descriptive regime available." if regime else "No admitted regime context.",
        "Regime labels summarize price paths, not independent evidence.", "Verify regime against closed bars.")
    r = brief.get("market_regime") if regime else None
    ratio = r.get("volatility_ratio") if isinstance(r, dict) else None
    state = r.get("volatility_state") if isinstance(r, dict) else None
    ratio_valid = type(ratio) in (int, float) and isfinite(ratio) and ratio >= 0
    valid = ratio_valid and ((state == "EXPANDING" and ratio >= 1.5) or
                             (state == "CONTRACTING" and ratio <= 2/3) or
                             (state == "COMPARABLE" and 2/3 < ratio < 1.5))
    add("VOLATILITY", "OBSERVED_CHANGE" if valid and state != "COMPARABLE" else
        "CONTEXT_ONLY" if valid else "MISSING_CONTEXT", [eid] if valid else [],
        f"Closed-bar volatility ratio {ratio:.6g}; {state}." if valid else "No consistent comparable volatility ratio.",
        "A short rolling window or small baseline can exaggerate a change.", "Review both 24-hour windows and risk assumptions.")
    micro = {x["source"]: x for x in result["context_only"]}
    for check, source, why, alternative, nxt in (
        ("LIQUIDITY", "depth", "A fresh spot depth snapshot is available; fill quality is not established.", "Displayed depth can disappear; spot depth does not describe derivatives.", "Check intended size, venue and replayed book walk."),
        ("FUNDING", "funding", "A settled perpetual funding observation is available; future charges are unknown.", "Settlement rate may change; spot positions do not pay perpetual funding.", "Check instrument, holding horizon and actual funding schedule."),
        ("OPEN_INTEREST", "open_interest", "A derivatives open-interest observation is available.", "Open interest is not net directional positioning.", "Check synchronized comparable observations."),
    ):
        item = micro.get(source)
        add(check, "CONTEXT_ONLY" if item else "MISSING_CONTEXT", [item["evidence_id"]] if item else [],
            why if item else "No fresh scope-matched observation admitted.", alternative, nxt)
    cross = reasoning_context.admit_cross_market(brief.get("cross_market_context"), result,
                                                brief["evidence"]["ingestion_time_ms"])
    correlations = [x for x in cross if x["correlation_24h"] is not None]
    add("CORRELATION", "CONTEXT_ONLY" if correlations else "MISSING_CONTEXT",
        [x["evidence_id"] for x in correlations] + ([eid] if correlations else []),
        "Synchronized 24-hour correlations available; portfolio dependence not assessed." if correlations else "No admitted comparable correlation.",
        "Short-window sample association may be unstable and is not causation.", "Check exposure weights and multiple historical windows.")
    macro = reasoning_context.inventory({"global_context": brief.get("global_context"), "evidence": brief["evidence"]}, result)
    add("MACRO", "CONTEXT_ONLY" if macro else "MISSING_CONTEXT", [x["evidence_id"] for x in macro],
        "Dated macro context available; exposure effect unknown." if macro else "No admitted macro context.",
        "Macro observations do not establish asset-specific causal effects.", "Check relevant releases, vintages and exposure sensitivity.")
    for check, why, alt, nxt in (
        ("CONCENTRATION", "No authorized portfolio weights.", "An isolated asset may not reflect portfolio exposure.", "Use existing portfolio-risk contract."),
        ("SLIPPAGE", "No intended size or verified execution-cost estimate.", "Snapshot book deviation is not realized slippage.", "Evaluate matching venue, size and execution assumptions."),
        ("TRANSACTION_COSTS", "No validated fee and cost schedule.", "Costs depend on instrument, tier and holding period.", "Reconcile costs using existing HELIX research."),
        ("RISK_MANDATE", "No evaluated risk mandate.", "User limits may be absent or outside this research context.", "Use existing Risk Firewall and Risk Budget."),
        ("HISTORICAL_FAILURE", "No admitted historical failure cohort.", "Past analogues may be selected or nonstationary.", "Retrieve point-in-time comparable failed hypotheses."),
    ):
        add(check, "NOT_ASSESSED", [], why, alt, nxt)
    add("ASSUMPTIONS", "UNPROVEN", [eid], "Directional continuation is an unproven hypothesis; no validated edge.",
        "Reversal, continuation or neither remain possible.", "Test confirmation and invalidation prospectively with costs.")
    add("EVIDENCE", "LIMITED_SCOPE", [eid], "One directional source family; contextual observations are not independent directional votes.",
        "Additional independent evidence could change the assessment.", "Replay source artifacts and test independent evidence.")
    return {"version": VERSION, "scope": result["scope"], "as_of_ms": as_of_ms,
            "anchor_evidence_id": eid, "findings": rows,
            "observed_findings": sum(x["state"] in ("OBSERVED_DISAGREEMENT", "OBSERVED_CHANGE") for x in rows),
            "missing_context": sum(x["state"] == "MISSING_CONTEXT" for x in rows),
            "not_assessed": sum(x["state"] == "NOT_ASSESSED" for x in rows),
            "source_boundary": "CALLER_REPLAY_REQUIRED", "source_replay_verified_here": False,
            "risk_firewall_status": base["risk_firewall_status"], "decision": "WAIT",
            "probability": None, "expected_value": None, "grants_execution_authority": False}
