"""Versioned render projection. No browser-provided decisions, alerts or fitted surfaces."""

import json
from dataclasses import dataclass
from hashlib import sha256
from typing import Literal

from pydantic import Field, model_validator

from ..decision_object import DecisionState, StructuredDecision
from .atlas import Snapshot, project_with_history
from .exchange import HOUR, INTERVAL_MS, Event, ExchangeAdapter, Strict, Timeframe, Venue
from .helix import Experiment, evaluate
from .risk import Evidence, Scenario, SentinelVerdict, scenario_result


@dataclass(frozen=True, slots=True)
class DecisionBinding:
    """Internal only. The producer verifies ownership and venue before binding a decision."""

    timeframe: Timeframe
    evidence: Evidence
    decision: StructuredDecision


class ChartCandle(Event):
    kind: Literal["candle"]
    timeframe: Timeframe


class ChartScenario(Scenario):
    timeframe: Timeframe


class ChartExperiment(Experiment):
    instrument: str
    venue: Venue
    timeframe: Timeframe


class ChartRequest(Strict):
    asset: str = Field(pattern=r"^[A-Z0-9]{1,18}$")
    venue: Venue
    timeframe: Timeframe
    as_of_ms: int = Field(gt=0, le=4102444800000)
    candles: list[ChartCandle] = Field(max_length=10000)
    scenario: ChartScenario | None = None
    experiment: ChartExperiment | None = None

    @model_validator(mode="after")
    def same_context(self):
        instrument = ExchangeAdapter(self.venue, self.asset, self.timeframe).instrument
        if instrument.asset != self.asset:
            raise ValueError("noncanonical asset")
        if any(
            (bar.asset, bar.venue, bar.timeframe) != (self.asset, self.venue, self.timeframe)
            for bar in self.candles
        ):
            raise ValueError("mismatched candle context")
        key = (instrument.canonical_id, self.venue, self.timeframe)
        if self.scenario:
            p = self.scenario.plan
            if (p.instrument, p.venue, self.scenario.timeframe) != key:
                raise ValueError("mismatched plan context")
            obs = self.scenario.observation
            if obs and obs.as_of_ms != self.as_of_ms:
                raise ValueError("mismatched guardian clock")
        exp = self.experiment
        if exp and ((exp.instrument, exp.venue, exp.timeframe) != key or exp.as_of_ms != self.as_of_ms):
            raise ValueError("mismatched experiment context")
        return self


class ChartContext(Strict):
    asset: str
    instrument: str
    venue: Venue
    symbol: str
    quote: str
    timeframe: Timeframe
    interval_ms: int
    as_of_ms: int
    license_mode: Literal["OFF", "DELAYED", "INTERNAL"]


class Bar(Strict):
    start_ms: int
    end_ms: int
    received_ms: int
    source_id: str
    open: float
    high: float
    low: float
    close: float
    volume_base: float


class Levels(Strict):
    method: Literal["prior_24h_range"]
    start_ms: int
    end_ms: int
    support: float
    resistance: float


class Regime(Strict):
    primary: str
    probabilities: dict[str, float]
    evidence: dict[str, float]
    confidence: float
    observed_at: str
    model_version: str
    features: dict[str, float]


class RiskMath(Strict):
    stop_pnl: str
    target_pnl: str
    tp1_then_stop_pnl: str | None
    net_rr: str
    max_quantity: str
    break_even: str
    notional: str


class GuardianMarker(Strict):
    state: Literal["UNAVAILABLE", "BREACHED", "CROSSED", "WATCH"]
    event_ms: int | None
    alert: Literal["NG_BE", "NG_SL"] | None
    level: str | None = None


class DecisionReference(Strict):
    decision_id: str
    model_version: str
    calculated_at_ms: int
    expires_at_ms: int
    horizon: str


class Interlocks(Strict):
    market: bool
    permission: bool
    reconciliation: bool
    protection: bool
    portfolio: bool
    sizing: bool
    kill_switch: bool


class ScenarioLayer(Strict):
    source: Literal["SIMULATION_PLAN", "ORACLE_PROPOSAL"]
    decision: DecisionReference | None
    side: Literal["LONG", "SHORT"]
    trigger: str
    invalidation: str
    tp1: str | None
    target: str
    math: RiskMath
    oracle: DecisionState
    sentinel: SentinelVerdict
    interlocks: Interlocks
    reasons: list[str]
    kill_reasons: list[str]
    guardian: GuardianMarker | None = None
    execution_authorized: Literal[False]


class CurvePoint(Strict):
    available_ms: int
    equity: float


class Cell(Strict):
    parameters: dict[str, float]
    score: float


class Surface(Strict):
    peak: float
    plateau: list[dict[str, float]]
    center: dict[str, float] | None
    cells: list[Cell]


class ResearchLayer(Strict):
    dataset_id: str
    policy: str
    challenger: Literal["PASS", "REVISE", "REJECT"]
    reasons: list[str]
    oos_curve: list[CurvePoint] | None
    surface: Surface
    psr: float
    dsr: float
    pbo: float


class ChartOverlayPacket(Strict):
    version: Literal["veto.chart-overlay.v1"]
    snapshot_id: str = Field(pattern="^[a-f0-9]{64}$")
    context: ChartContext
    status: Literal["LIVE", "DELAYED", "STALE", "UNAVAILABLE"]
    reason: str | None
    last_close_ms: int | None
    candles: list[Bar]
    levels: Levels | None
    regime: Regime | None
    scenario: ScenarioLayer | None
    helix: ResearchLayer | None
    execution_authorized: Literal[False]


class ChartResponse(Strict):
    schema_version: Literal["veto.quant.v3"] = Field(alias="schema")
    environment: Literal["SIMULATION", "OBSERVATION"]
    execution_authorized: Literal[False]
    data: ChartOverlayPacket


def _scenario_layer(scenario: ChartScenario, binding: DecisionBinding | None) -> ScenarioLayer:
    decision = binding.decision if binding else None
    result = scenario_result(scenario, evidence=binding.evidence if binding else None, decision=decision)
    reference = None
    if decision and result["oracle"] != DecisionState.UNAVAILABLE.value:
        reference = DecisionReference(
            decision_id=decision.decision_id,
            model_version=decision.model_version,
            calculated_at_ms=int(decision.last_evaluated_at.timestamp() * 1000),
            expires_at_ms=int(decision.expires_at.timestamp() * 1000),
            horizon=decision.proposal.horizon,
        )
    p = scenario.plan
    if scenario.observation:
        marker = result["guardian"]
        marker["event_ms"] = scenario.observation.event_ms if marker["state"] != "UNAVAILABLE" else None
    return ScenarioLayer(
        **{
            **result,
            "oracle": DecisionState(result["oracle"]),
            "sentinel": SentinelVerdict(result["sentinel"]),
            "source": "ORACLE_PROPOSAL" if reference else "SIMULATION_PLAN",
            "decision": reference,
            "side": p.side,
            "trigger": str(p.entry),
            "invalidation": str(p.stop),
            "tp1": str(p.tp1) if p.tp1 is not None else None,
            "target": str(p.target),
        }
    )


def build_packet(
    request: ChartRequest, *, provider_error: str | None = None, binding: DecisionBinding | None = None
) -> ChartOverlayPacket:
    """Reuse ATLAS's exact receipt cutoff, revision selection, freshness and regime."""
    return project_chart(request, provider_error=provider_error, binding=binding)[0]


def project_chart(
    request: ChartRequest,
    *,
    context_events: list[Event] | None = None,
    provider_error: str | None = None,
    binding: DecisionBinding | None = None,
) -> tuple[ChartOverlayPacket, dict]:
    """Project both the chart and its ATLAS row without a second market read."""
    if any(
        e.kind == "candle" or e.venue != request.venue or e.asset != request.asset
        for e in context_events or ()
    ):
        raise ValueError("invalid chart context event")
    r = request
    if binding and (
        r.scenario is None
        or binding.timeframe != r.timeframe
        or binding.evidence.plan != r.scenario.plan
        or binding.evidence.venue != r.venue
        or binding.evidence.as_of_ms != r.as_of_ms
    ):
        raise ValueError("mismatched trusted chart context")
    adapter = ExchangeAdapter(r.venue, r.asset, r.timeframe)
    instrument = adapter.instrument
    snapshot, history = project_with_history(
        Snapshot(
            timeframe=r.timeframe,
            as_of_ms=r.as_of_ms,
            assets=[r.asset],
            events=[*r.candles, *(context_events or ())],
        )
    )
    row = next(m for m in snapshot["markets"] if m["venue"] == r.venue)
    channel = row["channels"]["candle"]
    interval = INTERVAL_MS[r.timeframe]
    context = ChartContext(
        asset=r.asset,
        instrument=instrument.canonical_id,
        symbol=adapter.symbol,
        venue=r.venue,
        quote=instrument.quote_currency,
        timeframe=r.timeframe,
        interval_ms=interval,
        as_of_ms=r.as_of_ms,
        license_mode=snapshot["mode"],
    )
    bars = [
        Bar(
            start_ms=b.event_ms - interval,
            end_ms=b.event_ms,
            received_ms=b.received_ms,
            source_id=b.source_id,
            **b.values,
        )
        for b in history.get((r.asset, r.venue), [])
    ]
    levels = None
    if row["regime"] is not None:
        # Regime already requires a contiguous 24h window. Exclude the latest bar
        # so a breakout cannot move the level used to assess that same bar.
        prior = bars[-(24 * HOUR // interval + 1) : -1]
        levels = Levels(
            method="prior_24h_range",
            start_ms=prior[0].start_ms,
            end_ms=prior[-1].end_ms,
            support=min(b.low for b in prior),
            resistance=max(b.high for b in prior),
        )
    scenario = research = None
    if row["status"] == "LIVE":
        if r.scenario:
            scenario = _scenario_layer(r.scenario, binding)
        if r.experiment:
            result = evaluate(r.experiment)
            research = ResearchLayer(**{k: result[k] for k in ResearchLayer.model_fields})
    fields = {
        "version": "veto.chart-overlay.v1",
        "context": context,
        "status": row["status"],
        "reason": provider_error or channel.get("reason"),
        "last_close_ms": channel.get("event_ms"),
        "candles": bars,
        "levels": levels,
        "regime": row["regime"],
        "scenario": scenario,
        "helix": research,
        "execution_authorized": False,
    }
    # Include all visible results, including corrections to earlier bars. Never
    # incorporate hidden/future events or credentials in the revision identifier.
    payload = json.dumps(
        fields,
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
        default=lambda obj: obj.model_dump(mode="json"),
    )
    return ChartOverlayPacket(snapshot_id=sha256(payload.encode()).hexdigest(), **fields), row
