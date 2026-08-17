from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Sequence

IdentityState = Literal["ACTIVE", "DEPRECATED", "RESEARCH", "BLOCKED"]
RegistryState = Literal["VALID", "CONFLICT", "CONTAMINATED"]


@dataclass(frozen=True)
class ContextIdentity:
    identity_id: str
    exact_context_key: str
    state: IdentityState
    parent_identity_id: str | None
    transition: Literal["ROOT", "SPLIT", "MERGE", "RECLASSIFY"]
    reason: str
    provenance_hash: str


@dataclass(frozen=True)
class ContextRegistryDecision:
    state: RegistryState
    active_identity_id: str | None
    lineage_depth: int
    reason: str


def validate_context_identity_registry(
    identities: Sequence[ContextIdentity], *, exact_context_key: str
) -> ContextRegistryDecision:
    if not identities:
        return ContextRegistryDecision("CONFLICT", None, 0, "context has no registered identity")

    ids = [i.identity_id for i in identities]
    prov = [i.provenance_hash for i in identities]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return ContextRegistryDecision("CONTAMINATED", None, 0, "duplicate identity/provenance or missing provenance")

    by_id = {i.identity_id: i for i in identities}
    relevant = [i for i in identities if i.exact_context_key == exact_context_key]
    active = [i for i in relevant if i.state == "ACTIVE"]
    if len(active) != 1:
        return ContextRegistryDecision("CONFLICT", None, 0, "exact context must have exactly one ACTIVE identity")

    for node in relevant:
        if node.transition == "ROOT" and node.parent_identity_id is not None:
            return ContextRegistryDecision("CONFLICT", None, 0, "ROOT identity cannot have a parent")
        if node.transition != "ROOT" and not node.parent_identity_id:
            return ContextRegistryDecision("CONFLICT", None, 0, "non-root identity requires a parent")
        if node.parent_identity_id and node.parent_identity_id not in by_id:
            return ContextRegistryDecision("CONFLICT", None, 0, "identity parent is missing from registry")

    depth = _depth(active[0], by_id)
    if depth < 0:
        return ContextRegistryDecision("CONFLICT", None, 0, "cycle detected in context lineage")

    # Any ancestor of the active identity must no longer be ACTIVE for the same exact context.
    cursor = active[0]
    seen: set[str] = set()
    while cursor.parent_identity_id:
        if cursor.identity_id in seen:
            return ContextRegistryDecision("CONFLICT", None, 0, "cycle detected in active lineage")
        seen.add(cursor.identity_id)
        parent = by_id[cursor.parent_identity_id]
        if parent.exact_context_key == exact_context_key and parent.state == "ACTIVE":
            return ContextRegistryDecision("CONFLICT", None, 0, "active identity has an ACTIVE ancestor for the same exact context")
        cursor = parent

    return ContextRegistryDecision("VALID", active[0].identity_id, depth, "context identity lineage is unique and internally consistent")


def _depth(node: ContextIdentity, by_id: dict[str, ContextIdentity]) -> int:
    depth = 1
    seen: set[str] = set()
    current = node
    while current.parent_identity_id:
        if current.identity_id in seen:
            return -1
        seen.add(current.identity_id)
        parent = by_id.get(current.parent_identity_id)
        if parent is None:
            return -1
        current = parent
        depth += 1
    return depth


def late_event_allowed(identity_id: str, identities: Sequence[ContextIdentity]) -> bool:
    matches = [i for i in identities if i.identity_id == identity_id]
    return len(matches) == 1 and matches[0].state in {"ACTIVE", "RESEARCH"}
