from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

import asyncpg

from .fund_factor_map import normalize_instrument_id
from .portfolio_brain import PortfolioExposure


PAPER_SOURCE_CLASS = "PAPER_SIMULATED"
PAPER_CAPITAL_AUTHORITY = "PAPER_ONLY"
PAPER_PORTFOLIO_REQUIRED = "PAPER_PORTFOLIO_REQUIRED"
PAPER_PORTFOLIO_BINDING_DISABLED = "PAPER_PORTFOLIO_BINDING_DISABLED"
PAPER_PORTFOLIO_AUTHORITY_VIOLATION = "PAPER_PORTFOLIO_AUTHORITY_VIOLATION"


@dataclass(frozen=True, slots=True)
class PaperCapitalContext:
    paper_portfolio_id: str
    owner_user_id: str
    cash_usd: float
    equity_usd: float
    realized_pnl_usd: float
    unrealized_pnl_usd: float
    fees_usd: float
    funding_usd: float
    updated_at: datetime
    positions: tuple[PortfolioExposure, ...]
    source_class: str = PAPER_SOURCE_CLASS
    capital_authority: str = PAPER_CAPITAL_AUTHORITY
    observed_equity_eligible: bool = False
    grants_execution_authority: bool = False
    grants_live_execution_authority: bool = False
    eligible_for_proof_edge: bool = False


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def paper_authority_is_valid(row: dict[str, Any]) -> bool:
    """Validate the hard PAPER boundary without granting any execution authority."""
    return (
        str(row.get("source_class") or "") == PAPER_SOURCE_CLASS
        and str(row.get("capital_authority") or "") == PAPER_CAPITAL_AUTHORITY
        and row.get("status") == "ACTIVE"
        and row.get("observed_equity_eligible") is False
        and row.get("grants_execution_authority") is False
        and row.get("eligible_for_proof_edge") is False
        and row.get("binding_observed_equity_eligible") is False
        and row.get("binding_grants_execution_authority") is False
        and row.get("binding_grants_live_execution_authority") is False
        and row.get("binding_eligible_for_proof_edge") is False
    )


async def load_bound_paper_capital_context(
    conn: asyncpg.Connection,
) -> tuple[PaperCapitalContext | None, str | None]:
    """Load the explicitly bound PAPER epoch.

    The worker must never infer a portfolio by selecting the first/only active
    user portfolio. A missing or disabled server binding is a data gap.
    """
    binding = await conn.fetchrow(
        """select b.paper_portfolio_id::text paper_portfolio_id,
                  b.owner_user_id::text owner_user_id,b.enabled,
                  b.observed_equity_eligible binding_observed_equity_eligible,
                  b.grants_execution_authority binding_grants_execution_authority,
                  b.grants_live_execution_authority binding_grants_live_execution_authority,
                  b.eligible_for_proof_edge binding_eligible_for_proof_edge,
                  p.owner_user_id::text portfolio_owner_user_id,p.status,
                  p.source_class,p.capital_authority,p.observed_equity_eligible,
                  p.grants_execution_authority,p.eligible_for_proof_edge,
                  p.cash_usd::float cash_usd,p.realized_pnl_usd::float realized_pnl_usd,
                  p.fees_usd::float fees_usd,p.funding_usd::float funding_usd,
                  p.updated_at
             from veto.paper_autonomy_binding b
             join veto.paper_portfolios p on p.paper_portfolio_id=b.paper_portfolio_id
            where b.singleton=true
            limit 1"""
    )
    if binding is None:
        return None, PAPER_PORTFOLIO_REQUIRED

    row = dict(binding)
    if not bool(row.get("enabled")):
        return None, PAPER_PORTFOLIO_BINDING_DISABLED
    if row.get("owner_user_id") != row.get("portfolio_owner_user_id"):
        return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION
    if not paper_authority_is_valid(row):
        return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION

    cash = _number(row.get("cash_usd"))
    realized = _number(row.get("realized_pnl_usd"))
    fees = _number(row.get("fees_usd"))
    funding = _number(row.get("funding_usd"))
    updated_at = row.get("updated_at")
    if cash is None or cash < 0 or realized is None or fees is None or funding is None:
        return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION
    if not isinstance(updated_at, datetime):
        return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION

    position_rows = await conn.fetch(
        """select symbol,side,notional_usd::float notional_usd,
                  unrealized_pnl_usd::float unrealized_pnl_usd,updated_at
             from veto.paper_portfolio_positions
            where paper_portfolio_id=$1::uuid
            order by symbol,side""",
        row["paper_portfolio_id"],
    )
    aggregated: dict[str, float] = {}
    unrealized = 0.0
    latest_update = updated_at
    for position in position_rows:
        notional = _number(position["notional_usd"])
        pnl = _number(position["unrealized_pnl_usd"])
        if notional is None or notional < 0 or pnl is None:
            return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION
        sign = -1.0 if str(position["side"]).upper() == "SHORT" else 1.0
        asset = normalize_instrument_id(str(position["symbol"]))
        aggregated[asset] = aggregated.get(asset, 0.0) + sign * notional
        unrealized += pnl
        position_update = position["updated_at"]
        if isinstance(position_update, datetime) and position_update > latest_update:
            latest_update = position_update

    # PAPER equity is derived only from the simulated ledger. It is never copied
    # into fund_accounts and never becomes observed equity.
    equity = cash + unrealized
    if equity <= 0:
        return None, PAPER_PORTFOLIO_AUTHORITY_VIOLATION

    positions = tuple(
        PortfolioExposure(asset=asset, signed_notional_usd=round(notional, 8))
        for asset, notional in sorted(aggregated.items())
        if abs(notional) > 1e-9
    )
    return PaperCapitalContext(
        paper_portfolio_id=str(row["paper_portfolio_id"]),
        owner_user_id=str(row["owner_user_id"]),
        cash_usd=cash,
        equity_usd=equity,
        realized_pnl_usd=realized,
        unrealized_pnl_usd=unrealized,
        fees_usd=fees,
        funding_usd=funding,
        updated_at=latest_update,
        positions=positions,
    ), None
