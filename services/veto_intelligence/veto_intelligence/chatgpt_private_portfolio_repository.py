from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import asyncpg

from .chatgpt_private_identity import PrivatePrincipal
from .portfolio_risk import PortfolioPosition, PortfolioState


PRIVATE_PORTFOLIO_SCOPE = "portfolio:read"


@dataclass(slots=True, frozen=True)
class PrivatePortfolioSnapshot:
    portfolio_id: str
    owner_subject: str
    tenant_id: str
    source: str
    observed_at: Any
    state: PortfolioState


class PrivatePortfolioRepository:
    """Read exact owner-scoped portfolio state from the private schema.

    Every lookup requires a verified principal and includes tenant_id and subject in the
    SQL predicate. Position rows are pinned to the exact portfolio observed_at value,
    preventing positions from different snapshots being mixed together.
    """

    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def resolve_active_portfolio_id(self, principal: PrivatePrincipal) -> str:
        """Resolve the owner's freshest non-revoked portfolio without exposing holdings."""
        principal.require_scope(PRIVATE_PORTFOLIO_SCOPE)
        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                select portfolio_id
                from private.veto_portfolios
                where tenant_id = $1
                  and owner_subject = $2
                  and revoked_at is null
                order by observed_at desc
                limit 1
                """,
                principal.tenant_id,
                principal.subject,
            )
        if row is None:
            raise ValueError("no active private portfolio exists for this authenticated principal")
        return str(row["portfolio_id"])

    async def load_latest(self, principal: PrivatePrincipal, *, portfolio_id: str) -> PrivatePortfolioSnapshot:
        principal.require_scope(PRIVATE_PORTFOLIO_SCOPE)
        clean_id = str(portfolio_id or "").strip()
        if not clean_id or len(clean_id) > 160:
            raise ValueError("portfolio_id is required and must be bounded")

        async with self.pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                select portfolio_id, owner_subject, tenant_id, source, observed_at,
                       account_equity_usd, maximum_gross_leverage,
                       maximum_asset_concentration, drawdown_budget_usd
                from private.veto_portfolios
                where portfolio_id = $1
                  and tenant_id = $2
                  and owner_subject = $3
                  and revoked_at is null
                order by observed_at desc
                limit 1
                """,
                clean_id,
                principal.tenant_id,
                principal.subject,
            )
            if row is None:
                raise ValueError("private portfolio is unavailable for this authenticated principal")

            position_rows = await conn.fetch(
                """
                select instrument_id, asset, signed_notional_usd, factor_exposures
                from private.veto_portfolio_positions
                where portfolio_id = $1
                  and tenant_id = $2
                  and owner_subject = $3
                  and observed_at = $4
                order by instrument_id
                """,
                clean_id,
                principal.tenant_id,
                principal.subject,
                row["observed_at"],
            )

        positions = tuple(
            PortfolioPosition(
                instrument_id=str(position["instrument_id"]),
                asset=str(position["asset"]),
                signed_notional_usd=float(position["signed_notional_usd"]),
                factor_exposures=dict(position["factor_exposures"] or {}),
            )
            for position in position_rows
        )
        state = PortfolioState(
            account_equity_usd=float(row["account_equity_usd"]),
            positions=positions,
            maximum_gross_leverage=float(row["maximum_gross_leverage"]),
            maximum_asset_concentration=float(row["maximum_asset_concentration"]),
            drawdown_budget_usd=(
                float(row["drawdown_budget_usd"]) if row["drawdown_budget_usd"] is not None else None
            ),
        )
        return PrivatePortfolioSnapshot(
            portfolio_id=str(row["portfolio_id"]),
            owner_subject=str(row["owner_subject"]),
            tenant_id=str(row["tenant_id"]),
            source=str(row["source"]),
            observed_at=row["observed_at"],
            state=state,
        )
