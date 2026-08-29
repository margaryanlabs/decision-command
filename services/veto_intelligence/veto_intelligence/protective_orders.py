from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


PROTECTIVE_ORDERS_VERSION = "protective-orders-v2-evidence-only"
_EPSILON = 1e-12


class ProtectiveKind(StrEnum):
    STOP_LOSS = "STOP_LOSS"
    TAKE_PROFIT = "TAKE_PROFIT"


class ProtectionCoverage(StrEnum):
    FULL = "FULL"


@dataclass(slots=True, frozen=True)
class ProtectiveRequirement:
    kind: ProtectiveKind
    exit_side: str
    trigger_price_usd: float
    quantity: float
    reduce_only: bool = True
    grants_execution_authority: bool = False

    def __post_init__(self) -> None:
        if self.exit_side not in {"BUY", "SELL"}:
            raise ValueError("Protective exit side must be BUY or SELL")
        if self.trigger_price_usd <= 0:
            raise ValueError("Protective trigger price must be positive")
        if self.quantity <= 0:
            raise ValueError("Protective quantity must be positive")
        if not self.reduce_only:
            raise ValueError("Protective requirements must always be reduce-only")
        if self.grants_execution_authority:
            raise ValueError("Protective evidence cannot grant execution authority")


@dataclass(slots=True, frozen=True)
class ProtectiveBundle:
    entry_side: str
    planned_entry_price_usd: float
    observed_fill_price_usd: float
    filled_quantity: float
    stop: ProtectiveRequirement
    target: ProtectiveRequirement
    coverage: ProtectionCoverage = ProtectionCoverage.FULL
    grants_execution_authority: bool = False
    version: str = PROTECTIVE_ORDERS_VERSION

    def __post_init__(self) -> None:
        if self.entry_side not in {"BUY", "SELL"}:
            raise ValueError("Entry side must be BUY or SELL")
        if self.planned_entry_price_usd <= 0 or self.observed_fill_price_usd <= 0:
            raise ValueError("Entry/fill prices must be positive")
        if self.filled_quantity <= 0:
            raise ValueError("Filled quantity must be positive")
        if self.grants_execution_authority:
            raise ValueError("Protective bundle cannot grant execution authority")
        expected_exit = "SELL" if self.entry_side == "BUY" else "BUY"
        if self.stop.exit_side != expected_exit or self.target.exit_side != expected_exit:
            raise ValueError("Protective requirements must exit the observed position")
        if abs(self.stop.quantity - self.filled_quantity) > _EPSILON:
            raise ValueError("Stop must cover 100% of filled quantity")
        if abs(self.target.quantity - self.filled_quantity) > _EPSILON:
            raise ValueError("Target must cover 100% of filled quantity")


def build_protective_bundle(
    *,
    entry_side: str,
    planned_entry_price_usd: float,
    observed_fill_price_usd: float,
    filled_quantity: float,
    stop_price_usd: float,
    target_price_usd: float,
    reduce_only_required: bool,
) -> ProtectiveBundle:
    """Build an evidence-only full-coverage stop/target requirement.

    The bundle describes what must protect a filled position. It does not submit,
    cancel, replace or amend exchange orders and cannot be used as execution
    authority. If the upstream derivatives policy does not require reduce-only
    exits, the bundle fails closed instead of weakening that invariant.
    """
    side = entry_side.strip().upper()
    if side not in {"BUY", "SELL"}:
        raise ValueError("Entry side must be BUY or SELL")
    if not reduce_only_required:
        raise ValueError("Protective bundle requires reduce-only exit policy")
    if planned_entry_price_usd <= 0 or observed_fill_price_usd <= 0:
        raise ValueError("Entry/fill prices must be positive")
    if filled_quantity <= 0:
        raise ValueError("Filled quantity must be positive")
    if stop_price_usd <= 0 or target_price_usd <= 0:
        raise ValueError("Stop/target prices must be positive")

    if side == "BUY":
        if stop_price_usd >= min(planned_entry_price_usd, observed_fill_price_usd):
            raise ValueError("LONG stop must remain below both planned entry and observed fill")
        if target_price_usd <= max(planned_entry_price_usd, observed_fill_price_usd):
            raise ValueError("LONG target must remain above both planned entry and observed fill")
        exit_side = "SELL"
    else:
        if stop_price_usd <= max(planned_entry_price_usd, observed_fill_price_usd):
            raise ValueError("SHORT stop must remain above both planned entry and observed fill")
        if target_price_usd >= min(planned_entry_price_usd, observed_fill_price_usd):
            raise ValueError("SHORT target must remain below both planned entry and observed fill")
        exit_side = "BUY"

    stop = ProtectiveRequirement(
        kind=ProtectiveKind.STOP_LOSS,
        exit_side=exit_side,
        trigger_price_usd=float(stop_price_usd),
        quantity=float(filled_quantity),
    )
    target = ProtectiveRequirement(
        kind=ProtectiveKind.TAKE_PROFIT,
        exit_side=exit_side,
        trigger_price_usd=float(target_price_usd),
        quantity=float(filled_quantity),
    )
    return ProtectiveBundle(
        entry_side=side,
        planned_entry_price_usd=float(planned_entry_price_usd),
        observed_fill_price_usd=float(observed_fill_price_usd),
        filled_quantity=float(filled_quantity),
        stop=stop,
        target=target,
    )
