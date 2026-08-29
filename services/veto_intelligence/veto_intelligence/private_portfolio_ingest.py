from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Mapping
import uuid

import asyncpg

from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_provider_connections import sanitize_provider


PRIVATE_PORTFOLIO_INGEST_VERSION = "private-portfolio-ingest-v1"


@dataclass(slots=True, frozen=True)
class NormalizedProviderPosition:
    instrument_id: str
    asset: str
    signed_notional_usd: float
    factor_exposures: Mapping[str, float]


def normalize_provider_position(row: Mapping[str, Any]) -> NormalizedProviderPosition:
    instrument = str(row.get("instrument_id") or "").strip().upper()
    asset = str(row.get("asset") or instrument).strip().upper()
    if not instrument or len(instrument) > 64 or not asset or len(asset) > 64:
        raise ValueError("provider position requires bounded instrument_id and asset")
    try:
        notional = float(row["signed_notional_usd"])
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("provider position signed_notional_usd must be numeric") from exc
    if notional != notional or notional in (float("inf"), float("-inf")):
        raise ValueError("provider position signed_notional_usd must be finite")
    raw_factors = row.get("factor_exposures") or {}
    if not isinstance(raw_factors, Mapping):
        raise ValueError("factor_exposures must be an object")
    factors: dict[str, float] = {}
    for key, value in raw_factors.items():
        name = str(key).strip()
        if not name or len(name) > 64:
            raise ValueError("factor exposure name is invalid")
        loading = float(value)
        if loading != loading or abs(loading) > 10:
            raise ValueError("factor exposure loading is invalid")
        factors[name] = loading
    return NormalizedProviderPosition(instrument, asset, notional, factors)


async def persist_normalized_portfolio_snapshot(
    connection: asyncpg.Connection,
    *,
    principal: PrivatePrincipal,
    provider: str,
    external_account_id: str,
    account_equity_usd: float,
    positions: list[Mapping[str, Any]],
    maximum_gross_leverage: float = 1.5,
    maximum_asset_concentration: float = 0.35,
    drawdown_budget_usd: float | None = None,
    observed_at: datetime | None = None,
    portfolio_id: str | None = None,
) -> str:
    """Persist one atomic owner-scoped snapshot produced by a read-only provider sync.

    The caller must already have authenticated the provider connection. This boundary
    accepts normalized portfolio values only; API credentials/tokens must never be
    included in the payload or written to portfolio tables.
    """
    principal.require_scope("portfolio:read")
    provider_name = sanitize_provider(provider)
    equity = float(account_equity_usd)
    if equity <= 0 or equity != equity:
        raise ValueError("account_equity_usd must be positive and finite")
    if len(positions) > 5000:
        raise ValueError("portfolio snapshot exceeds maximum position count")
    normalized = [normalize_provider_position(row) for row in positions]
    observed = observed_at or datetime.now(timezone.utc)
    if observed.tzinfo is None:
        observed = observed.replace(tzinfo=timezone.utc)
    pid = str(portfolio_id or f"pf_{uuid.uuid4().hex}")

    async with connection.transaction():
        await connection.execute(
            """
            insert into private.veto_portfolios(
                portfolio_id, owner_subject, tenant_id, source, observed_at,
                account_equity_usd, maximum_gross_leverage,
                maximum_asset_concentration, drawdown_budget_usd
            ) values($1,$2,$3,$4,$5,$6,$7,$8,$9)
            """,
            pid,
            principal.subject,
            principal.tenant_id,
            provider_name,
            observed,
            equity,
            float(maximum_gross_leverage),
            float(maximum_asset_concentration),
            None if drawdown_budget_usd is None else float(drawdown_budget_usd),
        )
        if normalized:
            await connection.executemany(
                """
                insert into private.veto_portfolio_positions(
                    portfolio_id, owner_subject, tenant_id, observed_at,
                    instrument_id, asset, signed_notional_usd, factor_exposures
                ) values($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
                """,
                [
                    (
                        pid,
                        principal.subject,
                        principal.tenant_id,
                        observed,
                        row.instrument_id,
                        row.asset,
                        row.signed_notional_usd,
                        dict(row.factor_exposures),
                    )
                    for row in normalized
                ],
            )
    return pid
