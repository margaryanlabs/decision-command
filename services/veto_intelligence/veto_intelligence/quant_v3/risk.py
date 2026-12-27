"""Linear perpetual scenarios, independent paper interlocks and alert-only Guardian."""

from dataclasses import dataclass
from decimal import ROUND_CEILING, ROUND_FLOOR, localcontext
from decimal import Decimal as D
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BeforeValidator, Field, model_validator

from ..decision_object import DecisionState, StructuredDecision
from ..hierarchical_kill_switch import KillSwitchDecision, KillSwitchState, evaluate_kill_switch
from .exchange import Strict, Venue


def decimal(value):
    if not isinstance(value, (D, str)) or len(str(value)) > 42:
        raise ValueError("send decimal strings")
    try:
        result = D(value)
    except ArithmeticError as exc:
        raise ValueError("invalid decimal") from exc
    if not result.is_finite() or result.as_tuple().exponent < -16 or result.as_tuple().exponent > 16:
        raise ValueError("non-finite or unsupported precision")
    return result


Positive = Annotated[D, BeforeValidator(decimal), Field(gt=0, le=D("1e16"))]
Cost = Annotated[D, BeforeValidator(decimal), Field(ge=0, lt=D("0.1"))]
Amount = Annotated[D, BeforeValidator(decimal), Field(ge=0, le=D("1e16"))]


class Plan(Strict):
    instrument: str = Field(pattern=r"^[A-Z0-9]{1,18}-(USD|USDT):perpetual$")
    venue: Venue
    side: Literal["LONG", "SHORT"]
    entry: Positive
    stop: Positive
    target: Positive
    quantity: Positive
    step: Positive
    tick: Positive
    min_notional: Amount
    entry_fee: Cost
    exit_fee: Cost
    slippage: Cost
    funding_cost_per_unit: Amount
    risk_budget: Positive
    max_notional: Positive
    available_margin: Positive
    leverage: Positive
    depth_base: Positive
    tp1: Positive | None = None
    tp1_quantity: Positive | None = None

    @property
    def sign(self):
        return 1 if self.side == "LONG" else -1

    @model_validator(mode="after")
    def geometry(self):
        if self.venue == "deribit":
            raise ValueError("inverse payoff is unsupported")
        if not self.instrument.endswith(
            "-USD:perpetual" if self.venue == "hyperliquid" else "-USDT:perpetual"
        ):
            raise ValueError("incorrect quote currency")
        if (
            self.leverage < 1
            or (self.entry - self.stop) * self.sign <= 0
            or (self.target - self.entry) * self.sign <= 0
        ):
            raise ValueError("invalid geometry or leverage")
        with localcontext() as ctx:
            ctx.prec = 80
            if self.quantity % self.step or any(p % self.tick for p in (self.entry, self.stop, self.target)):
                raise ValueError("off tick or step")
            if (self.tp1 is None) != (self.tp1_quantity is None):
                raise ValueError("incomplete partial")
            if self.tp1 is not None and (
                self.tp1_quantity >= self.quantity
                or self.tp1_quantity % self.step
                or self.tp1 % self.tick
                or (self.tp1 - self.entry) * self.sign <= 0
                or (self.target - self.tp1) * self.sign <= 0
            ):
                raise ValueError("invalid partial")
        return self


class Observation(Strict):
    as_of_ms: int = Field(gt=0)
    event_ms: int = Field(gt=0)
    received_ms: int = Field(gt=0)
    mark: Positive
    current_stop: Positive
    activation_r: Positive
    previous_event_ms: int = Field(ge=0)
    previous_mark: Positive


def unit_pnl(plan, price):
    d = plan.sign
    entry = plan.entry * (1 + d * plan.slippage)
    exit_price = price * (1 - d * plan.slippage)
    return (
        d * (exit_price - entry)
        - entry * plan.entry_fee
        - exit_price * plan.exit_fee
        - plan.funding_cost_per_unit
    )


def calculate(plan: Plan):
    with localcontext() as ctx:
        ctx.prec = 80
        d = plan.sign
        entry = plan.entry * (1 + d * plan.slippage)
        risk = -unit_pnl(plan, plan.stop)
        reward = unit_pnl(plan, plan.target)
        cap = min(
            plan.risk_budget / risk,
            plan.max_notional / entry,
            plan.available_margin / (entry * (1 / plan.leverage + plan.entry_fee)),
            plan.depth_base,
        )
        size = (cap // plan.step) * plan.step
        if size * entry < plan.min_notional:
            size = D(0)
        be = (entry * (d + plan.entry_fee) + plan.funding_cost_per_unit) / (
            (d - plan.exit_fee) * (1 - d * plan.slippage)
        )
        be = (be / plan.tick).to_integral_value(rounding=ROUND_CEILING if d == 1 else ROUND_FLOOR) * plan.tick
        if be <= 0:
            raise ValueError("break-even unreachable")
        total = plan.quantity * reward
        retrace = None
        if plan.tp1 is not None:
            partial = plan.tp1_quantity * unit_pnl(plan, plan.tp1)
            remaining = plan.quantity - plan.tp1_quantity
            total = partial + remaining * reward
            retrace = partial - remaining * risk
        return {
            "stop_pnl": -risk * plan.quantity,
            "target_pnl": total,
            "tp1_then_stop_pnl": retrace,
            "net_rr": total / (risk * plan.quantity),
            "max_quantity": size,
            "break_even": be,
            "notional": entry * plan.quantity,
        }


def guardian(plan: Plan, obs: Observation, be: D):
    """One ordered mark transition. Stop takes priority, never loosen a stop."""
    if not (
        0 < obs.previous_event_ms < obs.event_ms <= obs.received_ms <= obs.as_of_ms
        and obs.as_of_ms - obs.event_ms <= 5000
        and obs.event_ms - obs.previous_event_ms <= 5000
    ):
        return {"state": "UNAVAILABLE", "alert": None}
    with localcontext() as ctx:
        ctx.prec = 80
        d = plan.sign
        trigger = plan.entry + d * abs(plan.entry - plan.stop) * obs.activation_r
        if (obs.mark - obs.current_stop) * d <= 0:
            return {"state": "BREACHED", "alert": "NG_SL", "level": obs.current_stop}
        if (
            (obs.previous_mark - trigger) * d < 0 <= (obs.mark - trigger) * d
            and (be - obs.current_stop) * d > 0
            and (obs.mark - be) * d > 0
        ):
            return {"state": "CROSSED", "alert": "NG_BE", "level": be}
        return {"state": "WATCH", "alert": None}


@dataclass(frozen=True)
class Evidence:
    """Only built by the trusted service. Never parsed from browser JSON."""

    as_of_ms: int
    observed_ms: int
    account: str
    strategy: str
    venue: str
    plan: Plan
    market_live: bool
    authorized: bool
    reconciled: bool
    protection_confirmed: bool
    portfolio_pass: bool
    switches: KillSwitchState


class SentinelVerdict(StrEnum):
    PASS = "PASS"
    VETO = "VETO"
    UNAVAILABLE = "UNAVAILABLE"


def _combined_switches(ev: Evidence) -> KillSwitchDecision:
    checks = [
        evaluate_kill_switch(
            ev.switches, venue=ev.venue, asset=key, strategy_id=ev.strategy, account_id=ev.account
        )
        for key in (ev.plan.instrument.split("-")[0], ev.plan.instrument)
    ]
    return KillSwitchDecision(
        blocked=any(check.blocked for check in checks),
        reasons=tuple(dict.fromkeys(reason for check in checks for reason in check.reasons)),
        quarantined_venue=any(check.quarantined_venue for check in checks),
        version=ev.switches.version,
    )


def assess(plan: Plan, *, evidence: Evidence | None = None, decision: StructuredDecision | None = None):
    math = calculate(plan)
    ev = evidence
    valid = bool(
        ev
        and ev.plan == plan
        and ev.venue == plan.venue
        and ev.account.strip()
        and ev.strategy.strip()
        and 0 < ev.observed_ms <= ev.as_of_ms <= ev.observed_ms + 5000
    )
    switches = _combined_switches(ev) if valid and isinstance(ev.switches, KillSwitchState) else None
    gates = {
        "market": valid and ev.market_live is True,
        "permission": valid and ev.authorized is True,
        "reconciliation": valid and ev.reconciled is True,
        "protection": valid and ev.protection_confirmed is True,
        "portfolio": valid and ev.portfolio_pass is True,
        "sizing": math["target_pnl"] > 0
        and plan.quantity <= math["max_quantity"]
        and math["notional"] >= plan.min_notional,
        "kill_switch": switches is not None and not switches.blocked,
    }
    if not gates["sizing"] or (switches and switches.blocked):
        verdict = SentinelVerdict.VETO
    elif not valid or switches is None:
        verdict = SentinelVerdict.UNAVAILABLE
    else:
        verdict = SentinelVerdict.PASS if all(gates.values()) else SentinelVerdict.VETO
    oracle = DecisionState.UNAVAILABLE
    if (
        decision
        and valid
        and not decision.stale
        and decision.last_evaluated_at.utcoffset() is not None
        and decision.last_evaluated_at.timestamp() * 1000 <= ev.as_of_ms
    ):
        p = decision.proposal
        if (
            p.instrument_id == plan.instrument
            and p.direction.value == plan.side
            and (D(str(p.entry)), D(str(p.stop)), D(str(p.target)), D(str(p.position_size)))
            == (plan.entry, plan.stop, plan.target, plan.entry * plan.quantity)
            and decision.created_at.utcoffset() is not None
            and decision.expires_at.utcoffset() is not None
            and decision.created_at.timestamp() * 1000 <= ev.as_of_ms < decision.expires_at.timestamp() * 1000
        ):
            oracle = decision.decision
    return {
        "math": math,
        "oracle": oracle.value,
        "sentinel": verdict.value,
        "interlocks": gates,
        "reasons": [key for key, value in gates.items() if not value],
        "kill_reasons": list(switches.reasons) if switches else [],
        "execution_authorized": False,
    }


class Scenario(Strict):
    plan: Plan
    observation: Observation | None = None


def scenario_result(
    scenario: Scenario, *, evidence: Evidence | None = None, decision: StructuredDecision | None = None
):
    """The sole simulation wire projection for both the risk and chart routes."""
    data = assess(scenario.plan, evidence=evidence, decision=decision)
    if scenario.observation:
        alert = guardian(scenario.plan, scenario.observation, data["math"]["break_even"])
        if "level" in alert:
            alert["level"] = str(alert["level"])
        data["guardian"] = alert
    data["math"] = {k: str(v) if v is not None else None for k, v in data["math"].items()}
    return data
