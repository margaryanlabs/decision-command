from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Mapping

from .admission import AdmissionResult
from .algorithmic_bot import AlgorithmicOrderPlan, StrategyContract, plan_algorithmic_order
from .bot_control import BotMode
from .capital_allocation import CapitalAllocation
from .execution_agent_v2 import ExecutionAgentPlan, build_execution_agent_plan
from .execution_router import ExecutionPlan
from .market_simulator import StressResult, run_stress_book, stress_authority
from .meta_controller import MetaControlDecision, MetaControlInput, StrategyAuthority, select_strategy_authority
from .portfolio_brain import PortfolioBrainDecision, PortfolioExposure, ProposedExposure, evaluate_portfolio_brain
from .strategy_lab import StrategyCandidate, rank_strategies


AUTONOMY_ORCHESTRATOR_VERSION = "autonomy-orchestrator-v1"


@dataclass(frozen=True, slots=True)
class AutonomyInputs:
    requested_mode: BotMode
    admission: AdmissionResult
    allocation: CapitalAllocation
    execution: ExecutionPlan
    reference_price: float
    expected_edge_bps: float | None
    strategy_contract: StrategyContract
    regime: str
    regime_confidence: float
    fio_state: str
    data_quality: float
    source_independence: float
    red_team_disagreement: float
    event_risk: float
    market_safety: str
    strategy_sample_status: Mapping[str, str]
    portfolio_existing: tuple[PortfolioExposure, ...]
    proposed_asset: str
    portfolio_equity_usd: float
    correlations: Mapping[tuple[str, str], float]
    volatility_risk: float
    kill_switch_engaged: bool = False


@dataclass(frozen=True, slots=True)
class AutonomyDecision:
    state: str
    meta: MetaControlDecision
    strategies: tuple[StrategyCandidate, ...]
    portfolio: PortfolioBrainDecision | None
    stress: tuple[StressResult, ...]
    algorithmic_order: AlgorithmicOrderPlan | None
    execution_agent: ExecutionAgentPlan | None
    reasons: tuple[str, ...]
    version: str = AUTONOMY_ORCHESTRATOR_VERSION


def _blocked_order_reason(meta: MetaControlDecision) -> tuple[str, ...]:
    if meta.authority is StrategyAuthority.BLOCKED:
        return ("meta-controller blocks new-entry authority", *meta.reasons)
    if meta.authority is StrategyAuthority.SIGNAL_ONLY:
        return ("meta-controller limits authority to signals", *meta.reasons)
    if meta.authority is StrategyAuthority.SHADOW:
        return ("meta-controller limits strategy to shadow research", *meta.reasons)
    return ()


def evaluate_autonomy(inputs: AutonomyInputs) -> AutonomyDecision:
    candidates = rank_strategies(
        regime=inputs.regime,
        regime_confidence=inputs.regime_confidence,
        data_quality=inputs.data_quality,
        source_independence=inputs.source_independence,
        event_risk=inputs.event_risk,
        red_team_disagreement=inputs.red_team_disagreement,
        sample_status_by_strategy=dict(inputs.strategy_sample_status),
    )
    meta = select_strategy_authority(
        MetaControlInput(
            inputs.regime,
            inputs.regime_confidence,
            inputs.fio_state,
            inputs.data_quality,
            inputs.source_independence,
            inputs.red_team_disagreement,
            inputs.event_risk,
            inputs.market_safety,
            inputs.kill_switch_engaged,
        ),
        candidates,
    )
    authority_reasons = _blocked_order_reason(meta)
    if authority_reasons:
        return AutonomyDecision("WAIT", meta, candidates, None, (), None, None, tuple(dict.fromkeys(authority_reasons)))

    proposed_signed = inputs.allocation.maximum_notional_usd
    if inputs.admission.decision == "ENTER_SHORT":
        proposed_signed *= -1.0
    portfolio = evaluate_portfolio_brain(
        inputs.portfolio_existing,
        ProposedExposure(inputs.proposed_asset, proposed_signed),
        equity_usd=inputs.portfolio_equity_usd,
        correlations=inputs.correlations,
    )
    if portfolio.state in {"WAIT", "VETO"}:
        return AutonomyDecision("WAIT", meta, candidates, portfolio, (), None, None, portfolio.reasons)

    adjusted_allocation = inputs.allocation
    if portfolio.state == "REDUCE":
        new_maximum = round(inputs.allocation.maximum_notional_usd * portfolio.size_multiplier, 2)
        adjusted_allocation = replace(
            inputs.allocation,
            maximum_notional_usd=new_maximum,
            maximum_notional_pct_equity=round(100.0 * new_maximum / max(inputs.portfolio_equity_usd, 1e-9), 3),
            binding_constraint="PORTFOLIO_BRAIN",
            reasons=tuple((*inputs.allocation.reasons, *portfolio.reasons)),
        )

    order = plan_algorithmic_order(
        mode=inputs.requested_mode,
        admission=inputs.admission,
        allocation=adjusted_allocation,
        execution=inputs.execution,
        reference_price=inputs.reference_price,
        strategy=inputs.strategy_contract,
    )
    if not order.paper_executable:
        return AutonomyDecision("WAIT", meta, candidates, portfolio, (), order, None, order.reasons)

    stress = run_stress_book(inputs.execution, expected_edge_bps=inputs.expected_edge_bps)
    stress_state = stress_authority(stress)
    if stress_state == "VETO":
        reasons = tuple(dict.fromkeys(reason for result in stress for reason in result.reasons))
        return AutonomyDecision("WAIT", meta, candidates, portfolio, stress, order, None, reasons)

    agent = None
    if inputs.requested_mode is BotMode.EXECUTION_AGENT:
        agent = build_execution_agent_plan(
            inputs.execution,
            requested_notional_usd=order.notional_usd,
            stress_results=stress,
            volatility_risk=inputs.volatility_risk,
        )
        if not agent.paper_executable:
            return AutonomyDecision("WAIT", meta, candidates, portfolio, stress, order, agent, agent.reasons)

    reasons: tuple[str, ...] = ()
    if stress_state == "WATCH":
        reasons = ("stress book requires continuous re-evaluation",)
    return AutonomyDecision("READY", meta, candidates, portfolio, stress, order, agent, reasons)
