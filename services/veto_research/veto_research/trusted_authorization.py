"""Fail-closed candidate issuer over trusted server projections; no DB or HTTP.

Projection provenance, consent capture and atomic revocation remain integration gates.
Only the existing general public-text transport is eligible in this phase.
"""
from dataclasses import dataclass
from uuid import UUID
import re
from .unified_intelligence_policy import Mode, Depth, Coverage, DataScope, DEFAULT_DEPTH
from .openrouter_execution import Dispatch, body_for, digest
from .openrouter_streaming import stream_body_for
from .execution_orchestrator import Approval
from .commercial_economy import Economy


@dataclass(frozen=True)
class Entitlement:
    actor: UUID
    plan: str
    source: str
    verified_identity: bool
    active: bool
    valid_until_ms: int
    limited_modes_approved: frozenset[Mode]
    paid_order_id: str | None = None
    paid_policy_revision: str | None = None


@dataclass(frozen=True)
class Consent:
    actor: UUID
    request_id: UUID
    body_sha256: str
    scope: DataScope
    explicit: bool
    valid_until_ms: int


@dataclass(frozen=True)
class Endpoint:
    model_id: str
    provider_slug: str
    provider_name: str
    mode: Mode
    quality_passed: bool
    privacy_passed: bool
    streaming: bool
    prompt_price_per_million: int
    completion_price_per_million: int
    max_output: int
    quoted_cap_microusd: int
    valid_until_ms: int


def issue(*, economy, dispatch, text, depth, coverage, entitlement, consent,
          endpoint, streaming, now_ms, enabled):
    """Return candidate only from exact matching, unexpired server projections.

    No AI access inferred from Charts orders, operator status or browser fields.
    Non-default reasoning depth is denied until the provider contract supports it.
    """
    if (enabled is not True or type(streaming) is not bool or type(now_ms) is not int
            or now_ms <= 0 or not isinstance(economy, Economy)
            or not isinstance(dispatch, Dispatch) or not isinstance(entitlement, Entitlement)
            or not isinstance(consent, Consent) or not isinstance(endpoint, Endpoint)):
        return None
    d, e, c, m = dispatch, entitlement, consent, endpoint
    if (not isinstance(d.mode, Mode) or not isinstance(depth, Depth)
            or coverage is not Coverage.GAP or d.scope is not DataScope.PUBLIC
            or d.purpose != 'general' or depth not in (Depth.AUTO, DEFAULT_DEPTH[d.mode])):
        return None
    if (e.actor != d.actor or e.verified_identity is not True or e.active is not True
            or e.source != 'verified_ai_entitlement' or not isinstance(e.plan, str)
            or e.plan not in economy.plans or not isinstance(e.limited_modes_approved, frozenset)
            or any(not isinstance(mode, Mode) for mode in e.limited_modes_approved)):
        return None
    if e.plan == 'FREE':
        if e.paid_order_id is not None or e.paid_policy_revision is not None:
            return None
    elif (e.plan not in ('PLUS', 'PRO')
          or not isinstance(e.paid_order_id, str)
          or not re.fullmatch(r'vc_'+e.plan.lower()+r'_monthly_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', e.paid_order_id)
          or not isinstance(e.paid_policy_revision, str)
          or not re.fullmatch(r'[0-9a-f]{64}', e.paid_policy_revision)):
        return None
    plan = economy.plans[e.plan]
    if (d.mode not in plan.modes or (d.mode in plan.limited_modes and d.mode not in e.limited_modes_approved)
            or type(d.cap_microusd) is not int or not 0 < d.cap_microusd <= plan.external_budget_microusd):
        return None
    if (c.actor != d.actor or c.request_id != d.request_id or c.scope is not DataScope.PUBLIC
            or c.explicit is not True or c.body_sha256 != d.export_sha256):
        return None
    if (m.model_id != d.model_id or m.provider_slug != d.provider_slug or m.mode is not d.mode
            or m.quality_passed is not True or m.privacy_passed is not True
            or type(m.streaming) is not bool or (streaming and not m.streaming)
            or not isinstance(m.provider_name, str) or not 1 <= len(m.provider_name) <= 180
            or not m.provider_name.strip()
            or type(m.prompt_price_per_million) is not int or m.prompt_price_per_million != d.prompt_price_per_million
            or type(m.completion_price_per_million) is not int or m.completion_price_per_million != d.completion_price_per_million
            or type(m.max_output) is not int or not 0 < d.output_cap <= m.max_output
            or type(m.quoted_cap_microusd) is not int or m.quoted_cap_microusd != d.cap_microusd):
        return None
    deadlines = (e.valid_until_ms, c.valid_until_ms, m.valid_until_ms, d.expires_ms)
    if any(type(t) is not int or t <= now_ms for t in deadlines) or d.expires_ms-now_ms > 300000:
        return None
    try:
        body = stream_body_for(d, text) if streaming else body_for(d, text)
        if digest(body) != d.export_sha256:
            return None
    except (ValueError, TypeError, AttributeError):
        return None
    return Approval(d, m.provider_name, e.plan != 'FREE', streaming, min(deadlines),
                    e.paid_order_id, e.paid_policy_revision)


def still_valid(previous, **current):
    """Reissue from fresh server facts; changes require a new explicit approval."""
    return isinstance(previous, Approval) and issue(**current) == previous
