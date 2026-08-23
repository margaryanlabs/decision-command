from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Iterable

from .paper_broker import PaperBroker, PaperOrder
from .paper_performance import PaperTradeResult, summarize_paper_performance, PerformanceSummary
from .trading_bot import TradePlan


PAPER_RUNNER_VERSION = "continuous-paper-runner-v1"


@dataclass(slots=True, frozen=True)
class PaperMarketTick:
    observed_at: datetime
    symbol: str
    price: float
    available_notional_usd: float
    slippage_bps: float


@dataclass(slots=True, frozen=True)
class PaperDecisionEnvelope:
    decision_id: str
    asset: str
    regime: str
    plan: TradePlan
    risk_usd: float


@dataclass(slots=True)
class PaperRunState:
    broker: PaperBroker = field(default_factory=PaperBroker)
    open_orders: dict[str, PaperOrder] = field(default_factory=dict)
    closed_results: list[PaperTradeResult] = field(default_factory=list)
    last_tick_at: datetime | None = None
    runner_version: str = PAPER_RUNNER_VERSION


class ContinuousPaperRunner:
    def __init__(self, *, starting_equity_usd: float, state: PaperRunState | None = None):
        if starting_equity_usd <= 0:
            raise ValueError("starting_equity_usd must be positive")
        self.starting_equity_usd = starting_equity_usd
        self.state = state or PaperRunState()

    def submit(self, envelope: PaperDecisionEnvelope, tick: PaperMarketTick) -> PaperOrder:
        if tick.price <= 0 or tick.available_notional_usd < 0:
            raise ValueError("invalid market tick")
        client_order_id = f"{envelope.decision_id}:entry"
        order = self.state.broker.submit_market(
            envelope.plan,
            client_order_id=client_order_id,
            market_price=tick.price,
            available_notional_usd=tick.available_notional_usd,
            slippage_bps=tick.slippage_bps,
        )
        self.state.open_orders[envelope.decision_id] = order
        self.state.last_tick_at = tick.observed_at
        return order

    def record_closed_trade(
        self,
        *,
        decision_id: str,
        asset: str,
        regime: str,
        gross_pnl_usd: float,
        fees_usd: float,
        slippage_usd: float,
        funding_usd: float,
        risk_usd: float,
        holding_minutes: float,
    ) -> PaperTradeResult:
        result = PaperTradeResult(
            decision_id=decision_id,
            asset=asset,
            regime=regime,
            gross_pnl_usd=gross_pnl_usd,
            fees_usd=fees_usd,
            slippage_usd=slippage_usd,
            funding_usd=funding_usd,
            risk_usd=risk_usd,
            holding_minutes=holding_minutes,
        )
        self.state.closed_results.append(result)
        self.state.open_orders.pop(decision_id, None)
        return result

    def performance(self) -> PerformanceSummary:
        return summarize_paper_performance(
            self.state.closed_results,
            starting_equity_usd=self.starting_equity_usd,
        )

    def recover(self, prior_results: Iterable[PaperTradeResult], *, last_tick_at: datetime | None = None) -> None:
        # Recovery is append-free and deterministic: callers hydrate durable state,
        # then normal execution resumes with idempotent client order IDs.
        self.state.closed_results = list(prior_results)
        self.state.last_tick_at = last_tick_at

    def is_stale(self, *, now: datetime | None = None, maximum_age_seconds: float = 30.0) -> bool:
        now = now or datetime.now(timezone.utc)
        if self.state.last_tick_at is None:
            return True
        return (now - self.state.last_tick_at).total_seconds() > maximum_age_seconds
