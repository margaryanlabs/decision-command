"""Server-side provisional UHI commercial policy; no entitlement or payment grant."""
from dataclasses import dataclass
from decimal import Decimal
import json
from .unified_intelligence_policy import Mode

REVISION = "uhi-commercial-20261203-v1"
MICROUSD_PER_CREDIT = 1000

@dataclass(frozen=True)
class Plan:
    price_cents: int
    monthly_credits: int
    external_budget_microusd: int
    modes: tuple[Mode, ...]
    limited_modes: tuple[Mode, ...]

DEFAULT_PLANS = {
    "FREE": Plan(0, 50, 50_000, (Mode.PULSE, Mode.CORE), (Mode.CORE,)),
    "PLUS": Plan(1900, 3000, 3_000_000, (Mode.PULSE, Mode.CORE, Mode.APEX), (Mode.APEX,)),
    "PRO": Plan(4900, 9000, 9_000_000, tuple(Mode), (Mode.SIGMA,)),
    "RESEARCH": Plan(19900, 35000, 35_000_000, tuple(Mode), ()),
}
DEFAULT_PACKAGES = {1000:399, 5000:1500, 10000:2900, 25000:6900}
STANDARD_ESTIMATES = {Mode.PULSE:2, Mode.CORE:10, Mode.APEX:27, Mode.SIGMA:106}

@dataclass(frozen=True)
class Economy:
    plans: dict[str, Plan]
    packages: dict[int, int]
    welcome_days: int
    welcome_credits: int
    welcome_budget_microusd: int
    funding_fee_bps: int
    funding_fee_minimum_microusd: int
    alerts_microusd: tuple[int, ...]
    initial_allocations_microusd: tuple[int, int, int]

def integer(value, lower, upper):
    if type(value) is not int or not lower <= value <= upper:
        raise ValueError("INVALID_COMMERCIAL_CONFIG")
    return value

def load_economy(env):
    """Explicit server configuration. Missing config uses CEO provisional values.
    Invalid override fails closed. No client input, allowance grant or checkout.
    """
    raw = env.get("VETO_UHI_ECONOMY_JSON", "")
    overrides = json.loads(raw) if raw else {}
    if not isinstance(overrides, dict) or set(overrides) - {
        "plans", "packages", "welcome_days", "welcome_credits", "welcome_budget_microusd",
        "funding_fee_bps", "funding_fee_minimum_microusd", "alerts_microusd",
        "initial_allocations_microusd"}:
        raise ValueError("INVALID_COMMERCIAL_CONFIG")
    plans = dict(DEFAULT_PLANS)
    plan_overrides = overrides.get("plans", {})
    if not isinstance(plan_overrides, dict) or set(plan_overrides) - set(plans):
        raise ValueError("INVALID_PLAN")
    for name, fields in plan_overrides.items():
        if not isinstance(fields, dict) or set(fields) != {"price_cents", "monthly_credits", "external_budget_microusd"}:
            raise ValueError("INVALID_PLAN")
        old = plans[name]
        price = integer(fields["price_cents"], 0, 1000000)
        if (name == "FREE") != (price == 0):
            raise ValueError("INVALID_PRICE")
        credits = integer(fields["monthly_credits"], 0, 10000000)
        budget = integer(fields["external_budget_microusd"], 0, 10000000000)
        plans[name] = Plan(price, credits, budget, old.modes, old.limited_modes)
    packages = dict(DEFAULT_PACKAGES)
    for key, value in overrides.get("packages", {}).items():
        if key not in {str(k) for k in packages}:
            raise ValueError("INVALID_PACKAGE")
        packages[int(key)] = integer(value, 1, 1000000)
    alerts = tuple(integer(v, 1, 10000000000) for v in overrides.get(
        "alerts_microusd", [25_000_000, 15_000_000, 5_000_000]))
    if len(alerts) != 3 or not alerts[0] > alerts[1] > alerts[2]:
        raise ValueError("INVALID_ALERTS")
    allocations = tuple(integer(v, 0, 10000000000) for v in overrides.get(
        "initial_allocations_microusd", [15_000_000, 20_000_000, 15_000_000]))
    if len(allocations) != 3:
        raise ValueError("INVALID_ALLOCATIONS")
    return Economy(plans, packages, integer(overrides.get("welcome_days",7),1,365),
        integer(overrides.get("welcome_credits",100),0,1000000),
        integer(overrides.get("welcome_budget_microusd",100000),0,1000000000),
        integer(overrides.get("funding_fee_bps",550),0,10000),
        integer(overrides.get("funding_fee_minimum_microusd",800000),0,10000000),
        alerts, allocations)

def funding_fee(credit_purchase_microusd, economy):
    """Fee on a positive credit purchase, not on each request."""
    amount = integer(credit_purchase_microusd,1,10**12)
    return max(economy.funding_fee_minimum_microusd,
               (amount * economy.funding_fee_bps + 9999)//10000)

def allocated_external_cost(inference_microusd, *, funded_microusd, fee_microusd):
    amount = integer(inference_microusd,0,10**12)
    funded = integer(funded_microusd,1,10**12)
    fee = integer(fee_microusd,0,10**12)
    return amount + (amount * fee + funded - 1)//funded

def credits_for_cost(cost_microusd):
    return (integer(cost_microusd,0,10**12) + MICROUSD_PER_CREDIT - 1)//MICROUSD_PER_CREDIT

def contribution(revenue_microusd, external_microusd, payment_microusd, infrastructure_microusd):
    amounts = [integer(x,0,10**12) for x in (revenue_microusd,external_microusd,
        payment_microusd,infrastructure_microusd)]
    revenue, external, payment, infrastructure = amounts
    margin = revenue - external - payment - infrastructure
    return {"contribution_microusd":margin,
            "contribution_margin":Decimal(margin)/Decimal(revenue) if revenue else None}


def pack_economics(economy, *, credits, price_cents, payment_microusd,
                   infrastructure_microusd, other_cost_microusd, minimum_margin_bps):
    """Conservative full-redemption contribution, not authorization or funding.

    All costs and the minimum margin must be explicit trusted policy inputs.
    The credit cap already includes allocated provider funding fees; do not
    add them twice. Payment, infrastructure and other costs are separate.
    No catalogue override may silently reprice the fixed settlement revision.
    """
    credits = integer(credits, 1, 10_000_000)
    price_cents = integer(price_cents, 1, 1_000_000)
    if (DEFAULT_PACKAGES.get(credits) != price_cents
            or economy.packages.get(credits) != price_cents):
        raise ValueError("PACK_POLICY_MISMATCH")
    minimum_margin_bps = integer(minimum_margin_bps, 0, 10_000)
    payment, infrastructure, other = (integer(x, 0, 10**12) for x in (
        payment_microusd, infrastructure_microusd, other_cost_microusd))
    revenue = price_cents * 10_000
    external_cap = credits * MICROUSD_PER_CREDIT
    margin = revenue - external_cap - payment - infrastructure - other
    required = (revenue * minimum_margin_bps + 9999) // 10000
    return {"revenue_microusd": revenue, "external_cap_microusd": external_cap,
            "contribution_microusd": margin,
            "required_contribution_microusd": required,
            "remaining_cost_headroom_microusd": margin - required,
            "meets_margin": margin >= required}
