from __future__ import annotations

from dataclasses import dataclass
from statistics import mean
from typing import Iterable


METHODOLOGY_VERSION = "pilot-outcome-report-v1"


@dataclass(slots=True, frozen=True)
class PilotDecisionOutcome:
    decision: str
    signed_return_bps: float | None
    counterfactual: str | None
    realized_net_edge_bps: float | None = None
    realized_execution_cost_bps: float | None = None


@dataclass(slots=True, frozen=True)
class PilotOutcomeSummary:
    attribution_status: str
    attributed_decisions: int
    verified_24h_outcomes: int
    enter_count: int
    wait_count: int
    veto_count: int
    true_veto_count: int
    false_veto_count: int
    true_approval_count: int
    false_approval_count: int
    avoided_loss_bps: float | None
    missed_opportunity_bps: float | None
    mean_signed_outcome_bps: float | None
    mean_realized_net_edge_bps: float | None
    positive_net_edge_rate: float | None
    mean_execution_cost_bps: float | None
    limitations: tuple[str, ...]
    methodology_version: str = METHODOLOGY_VERSION


def summarize_pilot_outcomes(rows: Iterable[PilotDecisionOutcome], *, attributed_decisions: int) -> PilotOutcomeSummary:
    items = list(rows)
    limitations: list[str] = [
        "paper_only",
        "decision_value_evidence_not_realized_client_pnl",
        "24h_outcomes_are_directional_counterfactuals",
    ]
    if attributed_decisions <= 0:
        return PilotOutcomeSummary(
            "UNATTRIBUTED",0,0,0,0,0,0,0,0,0,None,None,None,None,None,None,
            tuple(limitations + ["no_explicit_workspace_decision_attribution"]),
        )
    verified=[r for r in items if r.signed_return_bps is not None]
    if len(verified) < 10:
        status="INSUFFICIENT"
        limitations.append("minimum_10_verified_24h_outcomes_required")
    else:
        status="ATTRIBUTED"
    enter=sum(1 for r in items if r.decision in {"ENTER","ENTER_LONG","ENTER_SHORT"})
    wait=sum(1 for r in items if r.decision=="WAIT")
    veto=sum(1 for r in items if r.decision=="VETO")
    true_veto=[r for r in verified if r.counterfactual=="TRUE_VETO"]
    false_veto=[r for r in verified if r.counterfactual=="FALSE_VETO"]
    true_approval=[r for r in verified if r.counterfactual=="TRUE_APPROVAL"]
    false_approval=[r for r in verified if r.counterfactual=="FALSE_APPROVAL"]
    avoided=[abs(float(r.signed_return_bps)) for r in true_veto if r.signed_return_bps is not None and r.signed_return_bps < 0]
    missed=[float(r.signed_return_bps) for r in false_veto if r.signed_return_bps is not None and r.signed_return_bps > 0]
    signed=[float(r.signed_return_bps) for r in verified if r.signed_return_bps is not None]
    net=[float(r.realized_net_edge_bps) for r in items if r.realized_net_edge_bps is not None]
    costs=[float(r.realized_execution_cost_bps) for r in items if r.realized_execution_cost_bps is not None]
    return PilotOutcomeSummary(
        status,attributed_decisions,len(verified),enter,wait,veto,
        len(true_veto),len(false_veto),len(true_approval),len(false_approval),
        round(sum(avoided),4) if avoided else None,
        round(sum(missed),4) if missed else None,
        round(mean(signed),4) if signed else None,
        round(mean(net),4) if net else None,
        round(sum(1 for x in net if x>0)/len(net),4) if net else None,
        round(mean(costs),4) if costs else None,
        tuple(limitations),
    )
