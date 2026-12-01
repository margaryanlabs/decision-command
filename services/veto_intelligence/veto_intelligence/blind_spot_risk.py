"""ADV-003B1: hypothetical-only adapter for existing portfolio and cost engines."""
from dataclasses import asdict
from hashlib import sha256
import json
from math import isfinite
import re

from .portfolio_risk import PortfolioState, PortfolioPosition, assess_portfolio_impact
from .edge_accounting import EdgeAccountingInput, account_realized_edge

VERSION = "blind-spot-risk-v1"


def _number(x, low, high):
    if type(x) not in (int, float) or not isfinite(x) or not low <= x <= high:
        raise ValueError("invalid bounded scenario number")


def _identifier(x):
    if not isinstance(x, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", x):
        raise ValueError("invalid scenario identifier")


def review_hypothetical(portfolio, *, asset, signed_notional_usd, scenario_id,
                        hypothetical, gross_return_bps=None, total_cost_bps=None):
    """Additional gross lot, not a netting/reduction or executable trade.

    Costs and gross return, if supplied, are explicit same-horizon scenario
    assumptions, not measured data. No user/account data should enter here.
    """
    if hypothetical is not True or not isinstance(portfolio, PortfolioState):
        raise ValueError("hypothetical portfolio required")
    _identifier(scenario_id)
    _identifier(asset)
    _number(portfolio.account_equity_usd, 1, 1e12)
    _number(portfolio.maximum_gross_leverage, 0.000001, 100)
    _number(portfolio.maximum_asset_concentration, 0.000001, 100)
    _number(signed_notional_usd, -1e12, 1e12)
    if signed_notional_usd == 0 or portfolio.drawdown_budget_usd is not None:
        raise ValueError("nonzero incremental lot; drawdown budget not supported")
    if not isinstance(portfolio.positions, tuple) or len(portfolio.positions) > 500:
        raise ValueError("invalid scenario positions")
    seen = set()
    for p in portfolio.positions:
        if not isinstance(p, PortfolioPosition):
            raise ValueError("invalid scenario position")
        _identifier(p.instrument_id)
        _identifier(p.asset)
        _number(p.signed_notional_usd, -1e12, 1e12)
        if p.instrument_id in seen or p.factor_exposures:
            raise ValueError("duplicate lot or unsupported factor assumptions")
        seen.add(p.instrument_id)
    if gross_return_bps is not None:
        _number(gross_return_bps, -100000, 100000)
    if total_cost_bps is not None:
        _number(total_cost_bps, 0, 100000)
    impact = assess_portfolio_impact(portfolio, asset=asset,
        signed_notional_usd=signed_notional_usd, factor_exposures={})
    economics = account_realized_edge(EdgeAccountingInput(gross_return_bps,
        total_cost_bps, None, None, 1.0 if signed_notional_usd > 0 else -1.0))
    payload = {"scenario_id": scenario_id, "portfolio": asdict(portfolio),
        "asset": asset, "signed_notional_usd": signed_notional_usd,
        "gross_return_bps": gross_return_bps, "total_cost_bps": total_cost_bps}
    digest = sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"),
                               allow_nan=False).encode()).hexdigest()
    net = economics.predicted_net_edge_bps
    return {"version": VERSION, "scenario_id": scenario_id,
        "scenario_hash": digest, "scope": "HYPOTHETICAL_ADDITIONAL_GROSS_LOT",
        "concentration": {"state": "CONDITIONAL_LIMIT_BREACH" if impact.limit_breached else "NO_CHECKED_LIMIT_BREACH",
            "method": impact.calculation_version,
            "gross_leverage_before": impact.gross_leverage_before,
            "gross_leverage_after": impact.gross_leverage_after,
            "asset_gross_concentration_after": impact.asset_concentration_after,
            "asset_net_concentration_after": impact.asset_net_concentration_after,
            "warnings": list(impact.warnings)},
        "transaction_costs": {"state": "MISSING_ASSUMPTIONS" if net is None else
            "CONDITIONAL_NONPOSITIVE_NET" if net <= 0 else "CONDITIONAL_POSITIVE_NET",
            "method": economics.version, "gross_return_bps": gross_return_bps,
            "assumed_total_cost_bps": total_cost_bps, "rounded_net_bps": net,
            "realized_net_bps": None, "validated_edge": False},
        "risk_mandate": "NOT_ASSESSED", "slippage": "NOT_ASSESSED",
        "historical_failure": "NOT_ASSESSED", "risk_firewall_status": "NOT_EVALUATED",
        "limitations": ["Synthetic assumptions, not authenticated portfolio or measured costs.",
            "Gross additional lot; no netting, hedging model or order execution.",
            "Cost input is an aggregate assumption, not fee/funding/slippage reconciliation.",
            "Rounded scenario arithmetic is not expected value or validated edge."],
        "decision": "WAIT", "grants_execution_authority": False}
