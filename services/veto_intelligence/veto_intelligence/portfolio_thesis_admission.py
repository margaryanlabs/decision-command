from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum

from .portfolio_thesis_risk import PortfolioThesisAction, PortfolioThesisAssessment
from .systemic_risk_gate import SystemicRiskAction, SystemicRiskVerdict


class PortfolioThesisAdmissionAction(StrEnum):
    ALLOW = "ALLOW"
    REDUCE = "REDUCE"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class PortfolioThesisAdmission:
    action: PortfolioThesisAdmissionAction
    risk_multiplier: Decimal
    reason_codes: tuple[str, ...]


def evaluate_portfolio_thesis_admission(
    *,
    concentration: PortfolioThesisAssessment,
    proposed_tags: frozenset[str],
    active_invalidated_tags: frozenset[str] = frozenset(),
    active_stressed_tags: frozenset[str] = frozenset(),
    systemic_risk: SystemicRiskVerdict | None = None,
) -> PortfolioThesisAdmission:
    if not proposed_tags:
        raise ValueError("proposed_tags must not be empty")

    invalidated_overlap = proposed_tags & active_invalidated_tags
    if invalidated_overlap:
        return PortfolioThesisAdmission(
            PortfolioThesisAdmissionAction.BLOCK,
            Decimal("0"),
            ("PROPOSED_THESIS_ALREADY_INVALIDATED", *tuple(sorted(invalidated_overlap))),
        )

    if systemic_risk is not None and systemic_risk.action is SystemicRiskAction.BLOCK:
        return PortfolioThesisAdmission(
            PortfolioThesisAdmissionAction.BLOCK,
            Decimal("0"),
            ("SYSTEMIC_CONTAGION_BLOCK", *systemic_risk.reason_codes),
        )

    if concentration.action is PortfolioThesisAction.BLOCK:
        return PortfolioThesisAdmission(
            PortfolioThesisAdmissionAction.BLOCK,
            Decimal("0"),
            ("PORTFOLIO_THESIS_CONCENTRATION_BLOCK", *concentration.reason_codes),
        )

    stressed_overlap = proposed_tags & active_stressed_tags
    multipliers = [Decimal("1")]
    reasons: list[str] = []
    if concentration.action is PortfolioThesisAction.REDUCE:
        multipliers.append(concentration.risk_multiplier)
        reasons.append("PORTFOLIO_THESIS_CONCENTRATION_REDUCE")
    if stressed_overlap:
        multipliers.append(Decimal("0.35"))
        reasons.extend(("PROPOSED_THESIS_DRIVER_STRESSED", *tuple(sorted(stressed_overlap))))
    if systemic_risk is not None and systemic_risk.action is SystemicRiskAction.REDUCE:
        multipliers.append(systemic_risk.risk_multiplier)
        reasons.extend(("SYSTEMIC_CONTAGION_REDUCE", *systemic_risk.reason_codes))

    multiplier = min(multipliers)
    if multiplier < Decimal("1"):
        return PortfolioThesisAdmission(PortfolioThesisAdmissionAction.REDUCE, multiplier, tuple(reasons))
    return PortfolioThesisAdmission(PortfolioThesisAdmissionAction.ALLOW, Decimal("1"), ())
