from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal, Sequence

from .shadow_execution import BookSnapshot, ShadowTradeResult, simulate_market_fill, resolve_shadow_trade

CounterfactualKind = Literal["ACTUAL", "NO_TRADE", "SIZE", "STOP_TARGET", "VENUE_PROXY"]


@dataclass(frozen=True)
class CounterfactualScenario:
    name: str
    kind: CounterfactualKind
    side: Literal["BUY", "SELL"]
    quantity: Decimal
    stop_price: Decimal
    target_price: Decimal
    taker_fee_bps: Decimal
    funding_bps: Decimal = Decimal("0")
    book: BookSnapshot | None = None


@dataclass(frozen=True)
class CounterfactualOutcome:
    name: str
    kind: CounterfactualKind
    net_pnl_usd: Decimal
    return_bps: Decimal
    exit_reason: str
    filled: bool
    regret_usd_vs_best: Decimal = Decimal("0")


@dataclass(frozen=True)
class CounterfactualReplay:
    outcomes: tuple[CounterfactualOutcome, ...]
    best_scenario: str
    best_net_pnl_usd: Decimal
    actual_net_pnl_usd: Decimal
    decision_regret_usd: Decimal


def replay_counterfactuals(
    *,
    actual_name: str,
    entry_book: BookSnapshot,
    future_prices: Sequence[Decimal],
    time_exit_price: Decimal | None,
    scenarios: Iterable[CounterfactualScenario],
) -> CounterfactualReplay:
    """Evaluate offline/shadow alternatives on the same post-entry path.

    This is an outcome-analysis tool, not an online decision oracle. Callers must only
    construct scenario inputs from information available at the original decision time.
    The future path is used solely after the fact to compare consequences consistently.
    """
    results: list[CounterfactualOutcome] = []
    actual_pnl: Decimal | None = None
    for scenario in scenarios:
        if scenario.kind == "NO_TRADE":
            outcome = CounterfactualOutcome(
                scenario.name, scenario.kind, Decimal("0"), Decimal("0"), "NO_TRADE", True,
            )
        else:
            book = scenario.book or entry_book
            fill = simulate_market_fill(book, side=scenario.side, quantity=scenario.quantity)
            resolved: ShadowTradeResult = resolve_shadow_trade(
                side=scenario.side,
                entry_fill=fill,
                stop_price=scenario.stop_price,
                target_price=scenario.target_price,
                future_prices=future_prices,
                taker_fee_bps=scenario.taker_fee_bps,
                funding_bps=scenario.funding_bps,
                time_exit_price=time_exit_price,
            )
            outcome = CounterfactualOutcome(
                scenario.name,
                scenario.kind,
                resolved.net_pnl_usd,
                resolved.return_on_notional_bps,
                resolved.exit_reason,
                resolved.exit_reason != "UNFILLED",
            )
        results.append(outcome)
        if scenario.name == actual_name:
            actual_pnl = outcome.net_pnl_usd

    if not results:
        raise ValueError("at least one scenario is required")
    if actual_pnl is None:
        raise ValueError("actual scenario is missing")
    best = max(results, key=lambda x: x.net_pnl_usd)
    enriched = tuple(
        CounterfactualOutcome(
            r.name, r.kind, r.net_pnl_usd, r.return_bps, r.exit_reason, r.filled,
            best.net_pnl_usd - r.net_pnl_usd,
        ) for r in results
    )
    return CounterfactualReplay(
        outcomes=enriched,
        best_scenario=best.name,
        best_net_pnl_usd=best.net_pnl_usd,
        actual_net_pnl_usd=actual_pnl,
        decision_regret_usd=best.net_pnl_usd - actual_pnl,
    )
