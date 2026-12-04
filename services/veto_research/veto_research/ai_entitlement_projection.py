"""Strict AI-specific activation projection. No payment mutation or credit grant.

Inputs must be loaded from authoritative server-owned records, never JWT user
metadata or browser fields. Charts proof alone cannot grant AI access.
"""
from dataclasses import dataclass
from uuid import UUID
from .trusted_authorization import Entitlement
from .unified_intelligence_policy import Mode

@dataclass(frozen=True)
class Activation:
    actor: UUID
    plan: str
    source: str
    source_order: str | None
    starts_ms: int
    ends_ms: int
    active: bool
    limited_modes: frozenset[Mode]

@dataclass(frozen=True)
class PaymentProof:
    actor: UUID
    plan: str
    order_id: str
    starts_ms: int
    ends_ms: int


def current_entitlement(*, actor, verified_identity, activation, payment, now_ms):
    """Free requires explicit approved activation too. Paid proof must match
    the current exact order and window; no annual/Stars/legacy/Research bridge.
    """
    if (not isinstance(actor, UUID) or verified_identity is not True
            or type(now_ms) is not int or now_ms<=0 or not isinstance(activation, Activation)):
        return None
    a=activation
    if (a.actor!=actor or a.active is not True or a.plan not in ('FREE','PLUS','PRO')
            or type(a.starts_ms) is not int or type(a.ends_ms) is not int
            or not 0<a.starts_ms<=now_ms<a.ends_ms
            or not isinstance(a.limited_modes,frozenset)
            or any(not isinstance(m,Mode) for m in a.limited_modes)):
        return None
    if a.plan=='FREE':
        if a.source!='approved_ai_free' or a.source_order is not None or payment is not None:
            return None
    else:
        if (a.source!='approved_ai_monthly' or not isinstance(payment,PaymentProof)
                or payment.actor!=actor or payment.plan!=a.plan
                or not isinstance(a.source_order,str) or not a.source_order
                or a.source_order!=payment.order_id
                or type(payment.starts_ms) is not int or type(payment.ends_ms) is not int
                or not 0<payment.starts_ms<=a.starts_ms<=now_ms<a.ends_ms<=payment.ends_ms
                or payment.ends_ms-payment.starts_ms>32*86400000):
            return None
    return Entitlement(actor,a.plan,'verified_ai_entitlement',True,True,a.ends_ms,a.limited_modes)
