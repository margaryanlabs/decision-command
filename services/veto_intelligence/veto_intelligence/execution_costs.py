from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal


@dataclass(frozen=True)
class CostAssumptions:
    """Round-trip trading cost assumptions expressed in basis points.

    Positive values are costs. Funding may be negative when the position is expected
    to receive funding over the planned holding period.
    """

    entry_fee_bps: Decimal
    exit_fee_bps: Decimal
    spread_bps: Decimal
    entry_slippage_bps: Decimal
    exit_slippage_bps: Decimal
    funding_bps: Decimal = Decimal("0")

    def validate(self) -> None:
        non_negative = {
            "entry_fee_bps": self.entry_fee_bps,
            "exit_fee_bps": self.exit_fee_bps,
            "spread_bps": self.spread_bps,
            "entry_slippage_bps": self.entry_slippage_bps,
            "exit_slippage_bps": self.exit_slippage_bps,
        }
        for name, value in non_negative.items():
            if value < 0:
                raise ValueError(f"{name} must be non-negative")


@dataclass(frozen=True)
class ExecutionCostEstimate:
    expected_gross_edge_bps: Decimal
    explicit_fee_bps: Decimal
    spread_bps: Decimal
    slippage_bps: Decimal
    funding_bps: Decimal
    total_cost_bps: Decimal
    net_edge_bps: Decimal


def estimate_round_trip_costs(
    *,
    assumptions: CostAssumptions,
    expected_gross_edge_bps: Decimal,
) -> ExecutionCostEstimate:
    """Return an auditable expected net edge after round-trip execution costs.

    Spread is counted once as an expected round-trip crossing cost because the input
    is defined as the full quoted bid/ask spread. Entry and exit slippage are counted
    independently. Funding is signed: positive means paid, negative means received.
    """

    assumptions.validate()
    explicit_fee_bps = assumptions.entry_fee_bps + assumptions.exit_fee_bps
    slippage_bps = assumptions.entry_slippage_bps + assumptions.exit_slippage_bps
    total_cost_bps = (
        explicit_fee_bps
        + assumptions.spread_bps
        + slippage_bps
        + assumptions.funding_bps
    )
    net_edge_bps = expected_gross_edge_bps - total_cost_bps
    return ExecutionCostEstimate(
        expected_gross_edge_bps=expected_gross_edge_bps,
        explicit_fee_bps=explicit_fee_bps,
        spread_bps=assumptions.spread_bps,
        slippage_bps=slippage_bps,
        funding_bps=assumptions.funding_bps,
        total_cost_bps=total_cost_bps,
        net_edge_bps=net_edge_bps,
    )
