from __future__ import annotations

from typing import Any, Mapping

import asyncpg

from .chatgpt_bridge import build_chatgpt_decision_brief
from .chatgpt_canonical_pretrade import _admission_context, _evidence, _regime
from .chatgpt_private_identity import PrivatePrincipal
from .chatgpt_private_portfolio_repository import PrivatePortfolioRepository
from .chatgpt_service import VetoEvidenceUnavailable
from .decision_object import Direction, TradeProposal
from .decision_repository import persist_structured_decision
from .portfolio_risk import assess_portfolio_impact
from .pretrade_engine import PRETRADE_ENGINE_VERSION, analyze_pretrade
from .pretrade_evidence_repository import load_latest_pretrade_evidence_snapshot


PRIVATE_CANONICAL_CHATGPT_VERSION = "chatgpt-private-canonical-pretrade-v1"


async def analyze_authenticated_canonical_pretrade(
    pool: asyncpg.Pool,
    *,
    principal: PrivatePrincipal,
    portfolio_id: str,
    symbol: str,
    direction: str,
    entry: float,
    stop: float,
    target: float,
    position_size: float,
    proposed_signed_notional_usd: float,
    factor_exposures: Mapping[str, float] | None = None,
    horizon: str = "1h",
    max_age_seconds: int = 30,
) -> dict[str, Any]:
    """Run canonical VETO pretrade with authenticated owner-scoped portfolio impact.

    The market snapshot remains the canonical public evidence plane. Private portfolio
    data is loaded separately through the verified principal and only joined in memory
    for this decision. Private state is never written into public evidence snapshots.
    """
    normalized_direction = str(direction or "").strip().upper()
    if normalized_direction not in {"LONG", "SHORT"}:
        raise ValueError("direction must be LONG or SHORT")

    portfolio_repository = PrivatePortfolioRepository(pool)
    portfolio_snapshot = await portfolio_repository.load_latest(principal, portfolio_id=portfolio_id)

    async with pool.acquire() as connection:
        row = await load_latest_pretrade_evidence_snapshot(
            connection,
            symbol=symbol,
            max_age_seconds=max_age_seconds,
        )
        if row is None:
            raise VetoEvidenceUnavailable(
                f"No fresh canonical pretrade evidence snapshot exists for {symbol}."
            )

        impact = assess_portfolio_impact(
            portfolio_snapshot.state,
            asset=str(row["instrument_id"]).upper(),
            signed_notional_usd=float(proposed_signed_notional_usd),
            factor_exposures=factor_exposures or {},
        )
        proposal = TradeProposal(
            instrument_id=str(row["instrument_id"]),
            direction=Direction(normalized_direction),
            entry=entry,
            stop=stop,
            target=target,
            position_size=position_size,
            account_size=portfolio_snapshot.state.account_equity_usd,
            horizon=horizon,
            strategy_tag="chatgpt-private-portfolio",
            existing_position=False,
        )

        # AdmissionContext remains market-only rather than pretending unobserved
        # drawdown/correlation metrics are zero. The authenticated PortfolioImpact is
        # passed separately and can still produce a hard portfolio VETO in the
        # StructuredDecision state machine.
        decision = analyze_pretrade(
            proposal=proposal,
            admission_context=_admission_context(row),
            regime=_regime(row),
            evidence=_evidence(row),
            event=None,
            execution=None,
            portfolio=impact,
        )

        await persist_structured_decision(
            connection,
            decision,
            user_id=principal.subject,
            privacy_scope="PRIVATE_OWNER_SCOPED",
            feature_snapshot_reference=str(row["source_feature_snapshot"]),
        )

    brief = build_chatgpt_decision_brief(decision).to_dict()
    brief.update(
        {
            "status": "CANONICAL_PRIVATE_PORTFOLIO_DECISION",
            "engine": PRETRADE_ENGINE_VERSION,
            "adapter_version": PRIVATE_CANONICAL_CHATGPT_VERSION,
            "evidence_snapshot_id": str(row["snapshot_id"]),
            "portfolio_scope": "AUTHENTICATED_OWNER_SCOPED",
            "portfolio": {
                "portfolio_id": portfolio_snapshot.portfolio_id,
                "source": portfolio_snapshot.source,
                "observed_at": portfolio_snapshot.observed_at,
                "gross_leverage_before": impact.gross_leverage_before,
                "gross_leverage_after": impact.gross_leverage_after,
                "asset_concentration_after": impact.asset_concentration_after,
                "incremental_factor_exposure": impact.incremental_factor_exposure,
                "limit_breached": impact.limit_breached,
                "warnings": list(impact.warnings),
            },
            "execution_scope": "UNOBSERVED_PRIVATE_STATE",
            "boundary": (
                "Canonical deterministic VETO decision joined with authenticated owner-scoped portfolio risk. "
                "Private portfolio data was not copied into the public evidence plane and no trade was executed."
            ),
        }
    )
    return brief
