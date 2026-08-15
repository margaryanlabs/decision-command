from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
from typing import Literal, Sequence

PeekingAuditState = Literal["CLEAR", "INVALID", "CONTAMINATED"]


@dataclass(frozen=True)
class SequentialLookSnapshot:
    experiment_id: str
    sample_size: int
    dataset_snapshot_id: str
    episode_ids: tuple[str, ...]

    def snapshot_hash(self) -> str:
        payload = "|".join(
            [
                self.experiment_id,
                str(self.sample_size),
                self.dataset_snapshot_id,
                ",".join(self.episode_ids),
            ]
        )
        return sha256(payload.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class SequentialPeekingAudit:
    state: PeekingAuditState
    audited_looks: int
    snapshot_hashes: tuple[str, ...]
    reason: str


def audit_sequential_look_provenance(
    *,
    experiment_id: str,
    planned_sample_looks: Sequence[int],
    snapshots: Sequence[SequentialLookSnapshot],
) -> SequentialPeekingAudit:
    """Reject post-hoc subset changes and duplicate/recomputed sequential looks.

    A valid audit is an exact prefix of the preregistered sample boundaries. Episode IDs
    must be unique within a look and nested across looks; once an episode enters a look it
    cannot disappear from a later cumulative snapshot. Dataset snapshot IDs must be unique
    so a boundary cannot be silently recomputed after inspecting the result.
    """
    planned = tuple(planned_sample_looks)
    if not planned or tuple(sorted(set(planned))) != planned:
        return SequentialPeekingAudit("INVALID", 0, (), "planned sample looks are invalid")
    if len(snapshots) > len(planned):
        return SequentialPeekingAudit("INVALID", len(snapshots), (), "more observed snapshots than preregistered looks")

    hashes: list[str] = []
    seen_snapshot_ids: set[str] = set()
    prior_episodes: set[str] = set()
    for index, snap in enumerate(snapshots):
        if snap.experiment_id != experiment_id:
            return SequentialPeekingAudit("CONTAMINATED", index, tuple(hashes), "snapshot belongs to a different experiment")
        if snap.sample_size != planned[index]:
            return SequentialPeekingAudit("INVALID", index + 1, tuple(hashes), "snapshot sample boundary was not preregistered")
        if len(snap.episode_ids) != snap.sample_size or len(set(snap.episode_ids)) != len(snap.episode_ids):
            return SequentialPeekingAudit("CONTAMINATED", index + 1, tuple(hashes), "snapshot contains duplicate or mismatched episode membership")
        if snap.dataset_snapshot_id in seen_snapshot_ids:
            return SequentialPeekingAudit("INVALID", index + 1, tuple(hashes), "dataset snapshot id was reused across sequential looks")
        current = set(snap.episode_ids)
        if not prior_episodes.issubset(current):
            return SequentialPeekingAudit("CONTAMINATED", index + 1, tuple(hashes), "later look removed episodes seen in an earlier cumulative look")
        seen_snapshot_ids.add(snap.dataset_snapshot_id)
        prior_episodes = current
        hashes.append(snap.snapshot_hash())

    return SequentialPeekingAudit(
        "CLEAR", len(snapshots), tuple(hashes),
        "sequential look provenance matches preregistered cumulative boundaries without post-hoc subset changes",
    )
