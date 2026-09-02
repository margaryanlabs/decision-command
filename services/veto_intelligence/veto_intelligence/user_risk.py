"""Owner-bound, deterministic user constraints; never a psychological diagnosis."""
from dataclasses import dataclass, asdict
from datetime import datetime
from hashlib import sha256
import json
from math import isfinite

from .decision_object import TradeProposal


def proposal_fingerprint(proposal: TradeProposal) -> str:
    return sha256(json.dumps(asdict(proposal), sort_keys=True, allow_nan=False).encode()).hexdigest()


@dataclass(frozen=True, slots=True)
class UserRiskContext:
    owner_id: str
    proposal_fingerprint: str
    observed_at: datetime
    source_reference: str
    policy_version: str
    complete: bool
    trades_today: int
    max_trades_per_day: int
    daily_loss_pct: float
    max_daily_loss_pct: float
    proposed_notional_usd: float
    max_notional_usd: float
    cooldown_until: datetime | None = None


def assess_user_risk(context: UserRiskContext | None, *, principal_id: str | None,
                     proposal: TradeProposal, now: datetime, required: bool = False) -> dict:
    """Only backend-observed owner-scoped contexts belong here, never browser claims.

    Missing required evidence blocks new risk. PASS means only that these user
    limits passed; market, portfolio and execution checks retain authority.
    """
    result = {"state": "NOT_CONFIGURED", "reasons": [], "grants_execution_authority": False,
              "version": "user-risk-v1"}
    if principal_id and (context is not None or required):
        result["owner_binding"] = sha256(principal_id.encode()).hexdigest()
    if context is None:
        if required:
            result.update(state="UNAVAILABLE", reasons=["USER_RISK_REQUIRED"])
        return result
    def unavailable():
        return {**result, "state": "UNAVAILABLE", "reasons": ["USER_RISK_EVIDENCE_UNAVAILABLE"]}
    if not principal_id or context.owner_id != principal_id or not context.source_reference or not context.policy_version:
        return unavailable()
    if context.complete is not True or now.utcoffset() is None or context.observed_at.utcoffset() is None:
        return unavailable()
    if not 0 <= (now - context.observed_at).total_seconds() <= 120:
        return unavailable()
    if context.proposal_fingerprint != proposal_fingerprint(proposal):
        return unavailable()
    for number in (context.trades_today, context.max_trades_per_day):
        if isinstance(number, bool) or not isinstance(number, int) or number < 0:
            return unavailable()
    for number in (context.daily_loss_pct, context.max_daily_loss_pct,
                   context.proposed_notional_usd, context.max_notional_usd):
        if isinstance(number, bool) or not isinstance(number, (int, float)) or not isfinite(number) or number < 0:
            return unavailable()
    if (context.max_trades_per_day < 1 or context.max_daily_loss_pct <= 0 or context.max_notional_usd <= 0
            or abs(context.proposed_notional_usd - proposal.position_size) > .01):
        return unavailable()
    reasons = []
    if context.trades_today >= context.max_trades_per_day:
        reasons.append("USER_DAILY_TRADE_LIMIT")
    if context.daily_loss_pct >= context.max_daily_loss_pct:
        reasons.append("USER_DAILY_LOSS_LIMIT")
    if context.proposed_notional_usd > context.max_notional_usd:
        reasons.append("USER_POSITION_SIZE_LIMIT")
    if context.cooldown_until is not None:
        if context.cooldown_until.utcoffset() is None:
            return unavailable()
        if context.cooldown_until > now:
            reasons.append("USER_COOLDOWN_ACTIVE")
    return {**result, "state": "VETO" if reasons else "PASS", "reasons": reasons,
            "policy_version": context.policy_version}
