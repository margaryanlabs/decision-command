from __future__ import annotations

from datetime import datetime
from typing import Iterable, Mapping
from uuid import UUID, uuid5

from .intelligence_officer import Evidence, Hypothesis, IntelligenceMission


OPTIONS_EVIDENCE_NAMESPACE=UUID("0f886578-bda7-4daf-b6af-70e314f3bd47")


def options_evidence(
    mission:IntelligenceMission,
    hypotheses:Iterable[Hypothesis],
    values:Mapping[str,float],
    qualities:Mapping[str,float],
    *,
    observed_at:datetime,
) -> tuple[Evidence,...]:
    hypotheses=tuple(hypotheses)
    atm=values.get("atm_iv")
    slope=values.get("iv_term_slope")
    rr=values.get("risk_reversal_25d")
    if atm is None and slope is None and rr is None:
        return ()

    markers:set[str]=set()
    strength=0.25
    claims:list[str]=[]
    if atm is not None:
        claims.append(f"ATM IV {atm:.4f}")
    if slope is not None:
        claims.append(f"IV term slope {slope:+.4f}")
        if abs(slope)>=0.02:
            markers.add("volatility_reprices")
            strength=max(strength,min(1.0,abs(slope)/0.08))
    if rr is not None:
        claims.append(f"25d risk reversal {rr:+.4f}")
        if abs(rr)>=0.04:
            markers.add("distribution_or_hedging_rises")
            strength=max(strength,min(1.0,abs(rr)/0.12))

    support:list[str]=[]
    contradict:list[str]=[]
    for hypothesis in hypotheses:
        true=set(hypothesis.expected_if_true)
        false=set(hypothesis.expected_if_false)
        if true & markers:
            support.append(hypothesis.hypothesis_id)
        if false & markers:
            contradict.append(hypothesis.hypothesis_id)

    quality_values=[qualities[name] for name in ("atm_iv","iv_term_slope","risk_reversal_25d") if name in qualities]
    reliability=sum(quality_values)/len(quality_values) if quality_values else 0.0
    evidence_id=str(uuid5(
        OPTIONS_EVIDENCE_NAMESPACE,
        f"{mission.mission_id}:{observed_at.isoformat()}:{','.join(sorted(values))}",
    ))
    return (Evidence(
        evidence_id=evidence_id,
        mission_id=mission.mission_id,
        family="options",
        claim="Observed options surface: "+", ".join(claims)+".",
        source="veto-options-feature-store",
        observed_at=observed_at,
        polarity=max(0.1,min(1.0,strength)),
        confidence=0.78 if markers else 0.58,
        reliability=max(0.0,min(1.0,reliability)),
        half_life_seconds=1800.0,
        hypothesis_ids=tuple(support),
        contradicts_hypothesis_ids=tuple(contradict),
        provenance="clickhouse:versioned_feature_values:options",
    ),)
