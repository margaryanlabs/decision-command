from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json

from .decision_thesis_lifecycle import ThesisDefinition


@dataclass(frozen=True)
class ThesisVersion:
    version_id: str
    parent_version_id: str | None
    thesis: ThesisDefinition
    content_hash: str
    amendment_reason: str | None = None
    requires_revalidation: bool = False


def _thesis_hash(thesis: ThesisDefinition) -> str:
    payload = {
        "thesis_id": thesis.thesis_id,
        "decision_id": thesis.decision_id,
        "weakening_threshold": str(thesis.weakening_threshold),
        "invalidation_threshold": str(thesis.invalidation_threshold),
        "conditions": [
            {
                "key": row.key,
                "importance": str(row.importance),
                "hard_invalidation": row.hard_invalidation,
            }
            for row in thesis.conditions
        ],
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return sha256(canonical.encode("utf-8")).hexdigest()


def create_initial_thesis_version(*, version_id: str, thesis: ThesisDefinition) -> ThesisVersion:
    if not version_id.strip():
        raise ValueError("version_id is required")
    return ThesisVersion(version_id, None, thesis, _thesis_hash(thesis), None, False)


def amend_thesis(
    *,
    current: ThesisVersion,
    version_id: str,
    amended: ThesisDefinition,
    reason: str,
) -> ThesisVersion:
    if not version_id.strip() or version_id == current.version_id:
        raise ValueError("a new version_id is required")
    if not reason.strip():
        raise ValueError("amendment reason is required")
    if amended.thesis_id != current.thesis.thesis_id or amended.decision_id != current.thesis.decision_id:
        raise ValueError("amendment cannot change thesis or decision identity")
    if _thesis_hash(amended) == current.content_hash:
        raise ValueError("amendment must change thesis content")
    return ThesisVersion(
        version_id=version_id,
        parent_version_id=current.version_id,
        thesis=amended,
        content_hash=_thesis_hash(amended),
        amendment_reason=reason,
        requires_revalidation=True,
    )


def verify_thesis_version(version: ThesisVersion) -> bool:
    return version.content_hash == _thesis_hash(version.thesis)


def authorize_amended_thesis(version: ThesisVersion, *, revalidated: bool) -> bool:
    if not verify_thesis_version(version):
        return False
    if version.requires_revalidation and not revalidated:
        return False
    return True
