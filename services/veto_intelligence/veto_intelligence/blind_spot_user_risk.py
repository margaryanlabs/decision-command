"""Internal, privacy-minimized view of existing owner-bound user risk checks."""
from datetime import datetime
from math import isfinite
from .decision_object import TradeProposal
from .user_risk import UserRiskContext, assess_user_risk

VERSION = "blind-spot-user-risk-v1"
REASONS = frozenset(("USER_DAILY_TRADE_LIMIT", "USER_DAILY_LOSS_LIMIT",
                     "USER_POSITION_SIZE_LIMIT", "USER_COOLDOWN_ACTIVE"))


def review(context, *, principal_id, proposal, now):
    """Caller must authenticate principal and load backend-observed context.

    This function is not authentication, RLS, or the complete Risk Firewall.
    No personal identifiers, policy values or owner hashes enter the output.
    """
    base = {"version": VERSION, "state": "UNAVAILABLE", "reason_codes": [],
            "risk_firewall_status": "NOT_EVALUATED", "decision": "WAIT",
            "grants_execution_authority": False}
    if (not isinstance(principal_id, str) or not principal_id or not isinstance(proposal, TradeProposal)
            or not isinstance(now, datetime) or now.utcoffset() is None
            or not isinstance(context, UserRiskContext)):
        return base
    nums = (proposal.entry, proposal.stop, proposal.target, proposal.position_size)
    if any(type(x) not in (int, float) or not isfinite(x) or x <= 0 for x in nums):
        return base
    if proposal.account_size is not None and (type(proposal.account_size) not in (int, float)
            or not isfinite(proposal.account_size) or proposal.account_size <= 0):
        return base
    try:
        result = assess_user_risk(context, principal_id=principal_id, proposal=proposal,
                                  now=now, required=True)
        if result["version"] != "user-risk-v1" or result["grants_execution_authority"] is not False:
            return base
        state, reasons = result["state"], result["reasons"]
        if state == "VETO" and reasons and all(x in REASONS for x in reasons):
            return {**base, "state": "USER_LIMIT_BLOCKED", "reason_codes": list(reasons)}
        if state == "PASS" and reasons == []:
            return {**base, "state": "USER_LIMITS_ONLY_PASSED"}
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError):
        pass
    return base
