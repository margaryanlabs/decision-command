"""Unified intelligence policy, Phase 1: no network, no spend, no execution grant.

Only trusted server-derived capability and entitlement inputs belong here.
This is a planning contract, not an authentication, billing or provider adapter.
"""
from dataclasses import dataclass
from enum import Enum

class Mode(str, Enum):
    PULSE = "pulse"
    CORE = "core"
    APEX = "apex"
    SIGMA = "sigma"

class Depth(str, Enum):
    AUTO = "auto"
    INSTANT = "instant"
    MEDIUM = "medium"
    HIGH = "high"
    EXTRA_HIGH = "extra_high"
    MAX = "max"

class Coverage(str, Enum):
    COMPLETE = "complete"
    PARTIAL = "partial"
    GAP = "gap"
    UNAVAILABLE = "unavailable"

class DataScope(str, Enum):
    PUBLIC = "public"
    PRIVATE = "private"
    UNKNOWN = "unknown"

class Route(str, Enum):
    NATIVE = "native"
    HYBRID_CANDIDATE = "hybrid_candidate"
    EXTERNAL_CANDIDATE = "external_candidate"
    LIMITED = "limited"
    DENIED = "denied"

DEFAULT_DEPTH = {
    Mode.PULSE: Depth.INSTANT,
    Mode.CORE: Depth.MEDIUM,
    Mode.APEX: Depth.HIGH,
    Mode.SIGMA: Depth.EXTRA_HIGH,
}

@dataclass(frozen=True)
class Policy:
    # No default commercial allowance or external activation.
    allowed_modes: frozenset[Mode] = frozenset()
    allowed_depths: frozenset[Depth] = frozenset()
    external_enabled: bool = False

@dataclass(frozen=True)
class RoutingPlan:
    route: Route
    depth: Depth | None
    reason: str
    # Even an eligible candidate must obtain a real reservation and export grant.
    provider_execution_authorized: bool = False
    budget_reserved: bool = False

def plan(*, mode: Mode, depth: Depth, coverage: Coverage, scope: DataScope,
         public_export_approved: bool, policy: Policy) -> RoutingPlan:
    """Fail closed for malformed input and preserve Native First.

    A private or unknown data scope never permits external export in phase 1.
    Missing source evidence is not replaced by provider-generated financial facts.
    """
    if (not isinstance(mode, Mode) or not isinstance(depth, Depth)
            or not isinstance(coverage, Coverage) or not isinstance(scope, DataScope)
            or type(public_export_approved) is not bool or not isinstance(policy, Policy)
            or type(policy.external_enabled) is not bool
            or not isinstance(policy.allowed_modes, frozenset)
            or not isinstance(policy.allowed_depths, frozenset)
            or any(not isinstance(m, Mode) for m in policy.allowed_modes)
            or any(not isinstance(d, Depth) for d in policy.allowed_depths)):
        return RoutingPlan(Route.DENIED, None, "INVALID_POLICY_INPUT")
    resolved = DEFAULT_DEPTH[mode] if depth is Depth.AUTO else depth
    if mode not in policy.allowed_modes or resolved not in policy.allowed_depths:
        return RoutingPlan(Route.DENIED, None, "ENTITLEMENT_REQUIRED")
    if coverage is Coverage.COMPLETE:
        return RoutingPlan(Route.NATIVE, resolved, "NATIVE_COVERAGE")
    if coverage is Coverage.UNAVAILABLE:
        return RoutingPlan(Route.LIMITED, resolved, "SOURCE_UNAVAILABLE")
    if scope is not DataScope.PUBLIC or not public_export_approved:
        return RoutingPlan(Route.LIMITED, resolved, "EXPORT_NOT_APPROVED")
    if not policy.external_enabled:
        return RoutingPlan(Route.LIMITED, resolved, "EXTERNAL_DISABLED")
    route = Route.HYBRID_CANDIDATE if coverage is Coverage.PARTIAL else Route.EXTERNAL_CANDIDATE
    return RoutingPlan(route, resolved, "REQUIRES_RESERVATION_AND_EXPORT_GRANT")
