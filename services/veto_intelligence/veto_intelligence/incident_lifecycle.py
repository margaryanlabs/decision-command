from __future__ import annotations

from dataclasses import dataclass
import re


_ASSET_MARKER=re.compile(r"\[asset=([A-Za-z0-9_./:-]+)\]",re.IGNORECASE)
_SNAPSHOT_ASSET=re.compile(r"snapshot recovery (?:failed|complete) for ([A-Za-z0-9_,./:-]+)",re.IGNORECASE)


@dataclass(frozen=True)
class AuxiliaryIncidentIdentity:
    incident_class: str
    segment: str | None
    incident_key: str


@dataclass(frozen=True)
class AuxiliaryRecovery:
    kind: str
    segments: tuple[str,...]=()


def _segments(detail:str)->tuple[str,...]:
    marker=_ASSET_MARKER.search(detail)
    if marker:
        return (marker.group(1).upper(),)
    snapshot=_SNAPSHOT_ASSET.search(detail)
    if snapshot:
        return tuple(sorted({part.strip().upper() for part in snapshot.group(1).split(",") if part.strip()}))
    return ()


def auxiliary_incident_identity(provider:str,detail:str)->AuxiliaryIncidentIdentity:
    """Create a stable incident identity without discarding first-observed detail."""
    normalized=detail.lower()
    segments=_segments(detail)
    segment=segments[0] if len(segments)==1 else None
    if normalized.startswith("auxiliary batch persistence failed"):
        incident_class="PERSISTENCE_FAILURE"
    elif normalized.startswith("raw observation buffer overflow"):
        incident_class="BUFFER_OVERFLOW"
    elif normalized.startswith("disconnect or parse failure"):
        incident_class="CONNECTION"
    elif normalized.startswith("snapshot recovery failed") or normalized.startswith("connected with incomplete snapshot recovery"):
        incident_class="SNAPSHOT_RECOVERY"
    elif "quality flags:" in normalized and "sequence_gap" in normalized:
        incident_class="SEQUENCE_GAP"
    elif "quality flags:" in normalized:
        incident_class="QUALITY_FLAGS"
    else:
        incident_class="AUXILIARY_DEGRADATION"
    key_segment=segment or "_"
    return AuxiliaryIncidentIdentity(
        incident_class=incident_class,
        segment=segment,
        incident_key=f"auxiliary:{provider.lower()}:{incident_class.lower()}:{key_segment.lower()}",
    )


def auxiliary_recovery(detail:str)->AuxiliaryRecovery|None:
    if detail == "connected":
        return AuxiliaryRecovery(kind="CONNECTED")
    if detail.startswith("snapshot recovery complete"):
        return AuxiliaryRecovery(kind="SNAPSHOT_RECOVERY",segments=_segments(detail))
    return None
