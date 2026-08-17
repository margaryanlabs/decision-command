from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Literal, Sequence

FinalizationState = Literal["FINALIZED", "PENDING", "BLOCKED"]

@dataclass(frozen=True)
class FinalFill:
    fill_id: str
    venue: str
    notional: Decimal
    fee: Decimal
    realized_pnl: Decimal
    provenance_hash: str

@dataclass(frozen=True)
class ExecutionGroupFinalization:
    state: FinalizationState
    closure_hash: str | None
    total_notional: Decimal
    total_fees: Decimal
    total_realized_pnl: Decimal
    reason: str


def finalize_execution_group(
    *,
    execution_group_id: str,
    verification_state: str,
    fills: Sequence[FinalFill],
    unresolved_order_ids: Sequence[str],
    account_exposure: Decimal,
    target_exposure: Decimal,
    account_provenance_hash: str,
    already_finalized: bool = False,
) -> ExecutionGroupFinalization:
    if already_finalized:
        return ExecutionGroupFinalization("FINALIZED", None, Decimal("0"), Decimal("0"), Decimal("0"), "execution group is already terminal; delayed events must be ignored")
    if verification_state != "RECOVERED":
        return ExecutionGroupFinalization("PENDING", None, Decimal("0"), Decimal("0"), Decimal("0"), "compensation verification has not reached RECOVERED")
    if unresolved_order_ids:
        return ExecutionGroupFinalization("PENDING", None, Decimal("0"), Decimal("0"), Decimal("0"), "unresolved/orphan orders remain")
    if not account_provenance_hash:
        return ExecutionGroupFinalization("BLOCKED", None, Decimal("0"), Decimal("0"), Decimal("0"), "missing account-position provenance")
    if account_exposure > target_exposure:
        return ExecutionGroupFinalization("PENDING", None, Decimal("0"), Decimal("0"), Decimal("0"), "account exposure remains above target")

    ids = [f.fill_id for f in fills]
    prov = [f.provenance_hash for f in fills]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return ExecutionGroupFinalization("BLOCKED", None, Decimal("0"), Decimal("0"), Decimal("0"), "duplicate or missing immutable fill provenance")
    if any(f.notional < 0 or f.fee < 0 for f in fills):
        return ExecutionGroupFinalization("BLOCKED", None, Decimal("0"), Decimal("0"), Decimal("0"), "invalid terminal fill accounting")

    total_notional = sum((f.notional for f in fills), Decimal("0"))
    total_fees = sum((f.fee for f in fills), Decimal("0"))
    total_pnl = sum((f.realized_pnl for f in fills), Decimal("0"))

    canonical = "|".join([
        execution_group_id,
        str(target_exposure),
        str(account_exposure),
        account_provenance_hash,
        *[
            f"{f.fill_id}:{f.venue}:{f.notional}:{f.fee}:{f.realized_pnl}:{f.provenance_hash}"
            for f in sorted(fills, key=lambda x: x.fill_id)
        ],
    ])
    closure_hash = sha256(canonical.encode("utf-8")).hexdigest()
    return ExecutionGroupFinalization("FINALIZED", closure_hash, total_notional, total_fees, total_pnl, "terminal execution truth is reconciled and cryptographically fingerprinted")


def should_accept_late_event(*, group_finalized: bool, event_execution_group_id: str, execution_group_id: str) -> bool:
    if event_execution_group_id != execution_group_id:
        return False
    return not group_finalized
