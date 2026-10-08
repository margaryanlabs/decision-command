"""Atomic, future-only VETO research capture journal. NEVER an execution feed.

One ClickHouse insert stores the entire source-provenanced labelled snapshot.
This avoids partial feature/label writes across multiple nontransactional tables.
Identical at-least-once retries are deduplicated on read; conflicting logical
capture IDs are quarantined rather than silently selecting the latest one.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
from math import isfinite
from typing import Mapping, Sequence

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False
CAPTURE_SCHEMA_VERSION = "veto-research-capture-journal-v1"


@dataclass(frozen=True, slots=True)
class ResearchCapture:
    capture_id: str
    payload_sha256: str
    instrument_id: str
    horizon: str
    episode_id: str
    event_observed_at: datetime
    available_at: datetime
    regime: str
    regime_model_version: str
    feature_count: int
    payload_json: str
    production_decision_authority: bool = False


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("research timestamps must be timezone-aware")
    return value.astimezone(timezone.utc)


def _json(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def make_research_capture(
    *, instrument_id: str, horizon: str, episode_id: str,
    regime: str, regime_model_version: str, source_feature_reference: str,
    event_observed_at: datetime, collector_started_at: datetime,
    captured_at: datetime, features: Sequence[Mapping[str, object]],
    max_lag_seconds: float = 30.0,
) -> ResearchCapture:
    """Freeze FIRST known-at capture time and original source event lineage.

    Features require event and availability provenance with explicit quality.
    The collector may know an old event only now; this cannot be backdated.
    The as-of label is available at captured_at, NOT event_observed_at.
    """
    for name, value in (("instrument", instrument_id), ("horizon", horizon),
                        ("episode", episode_id), ("regime", regime),
                        ("regime version", regime_model_version),
                        ("source reference", source_feature_reference)):
        if not value.strip():
            raise ValueError(f"{name} is required")
    event = _utc(event_observed_at)
    started = _utc(collector_started_at)
    captured = _utc(captured_at)
    if not isfinite(max_lag_seconds) or max_lag_seconds <= 0:
        raise ValueError("positive maximum lag required")
    if event < started or captured < started:
        raise ValueError("pre-collector history cannot be backfilled")
    if event > captured:
        raise ValueError("future market event cannot be published")
    if (captured - event).total_seconds() > max_lag_seconds:
        raise ValueError("source event is too stale to capture")
    # The source reference must bind the *original* timestamp and instrument.
    if not source_feature_reference.startswith(instrument_id + ":") or event_observed_at.isoformat() not in source_feature_reference:
        raise ValueError("source reference not bound to original source event")
    cleaned = []
    axes = set()
    for feature in features:
        name = str(feature.get("name") or "")
        domain = str(feature.get("domain") or "")
        version = str(feature.get("calculation_version") or "")
        lineage = feature.get("lineage_references")
        observed = feature.get("observed_at")
        quality = feature.get("quality_index")
        value = feature.get("value")
        if not name or not domain or not version or name in axes:
            raise ValueError("nonempty distinct research feature names/domains/versions required")
        axes.add(name)
        if not isinstance(observed, datetime):
            raise ValueError("original feature event timestamp required")
        feature_at = _utc(observed)
        if feature_at < started or feature_at > captured:
            raise ValueError("feature outside collector publication window")
        if (captured - feature_at).total_seconds() > max_lag_seconds:
            raise ValueError("stale feature cannot enter a fresh capture")
        if not isinstance(lineage, (tuple, list)) or not lineage or any(not isinstance(ref, str) or not ref.strip() for ref in lineage):
            raise ValueError("original feature lineage references required")
        if isinstance(quality, bool) or not isinstance(quality, (int, float)) or not isfinite(quality) or not 0 <= quality <= 1:
            raise ValueError("feature quality must be a finite index")
        if value is not None and (isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value)):
            raise ValueError("feature must be numeric or explicitly missing")
        cleaned.append({
            "name": name, "domain": domain, "calculation_version": version,
            "lineage_references": sorted(set(lineage)),
            "value": value, "quality_index": quality,
            "observed_at": feature_at.isoformat(), "available_at": captured.isoformat(),
        })
    if not cleaned:
        raise ValueError("no truly provenanced features to capture")
    cleaned.sort(key=lambda row: row["name"])
    identity = {
        "instrument_id": instrument_id, "horizon": horizon,
        "episode_id": episode_id, "source_feature_reference": source_feature_reference,
        "event_observed_at": event.isoformat(), "regime_model_version": regime_model_version,
    }
    capture_id = sha256(_json(identity).encode()).hexdigest()
    payload = {
        "schema_version": CAPTURE_SCHEMA_VERSION,
        "capture_id": capture_id,
        **identity,
        "regime": regime,
        "label_observed_at": captured.isoformat(),
        "label_available_at": captured.isoformat(),
        "features": cleaned,
        "production_decision_authority": False,
    }
    serialized = _json(payload)
    return ResearchCapture(
        capture_id=capture_id, payload_sha256=sha256(serialized.encode()).hexdigest(),
        instrument_id=instrument_id, horizon=horizon, episode_id=episode_id,
        event_observed_at=event, available_at=captured, regime=regime,
        regime_model_version=regime_model_version, feature_count=len(cleaned),
        payload_json=serialized,
    )


def journal_row(capture: ResearchCapture) -> dict[str, object]:
    """Encode a single atomic ClickHouse row without altering availability."""
    if capture.production_decision_authority:
        raise ValueError("live trading authority prohibited")
    if sha256(capture.payload_json.encode()).hexdigest() != capture.payload_sha256:
        raise ValueError("capture payload hash is invalid")
    return {
        "capture_id": capture.capture_id,
        "payload_sha256": capture.payload_sha256,
        "instrument_id": capture.instrument_id,
        "horizon": capture.horizon,
        "episode_id": capture.episode_id,
        "event_observed_at": _utc(capture.event_observed_at).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3],
        "available_at": _utc(capture.available_at).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3],
        "payload_json": capture.payload_json,
    }


def verified_captures(rows: Sequence[Mapping[str, object]], *, as_of: datetime) -> tuple[dict, ...]:
    """Quarantine retries, conflicts and post-cutoff data before PIT replay.

    Identical retries count only once. Conflicting payloads for the same ID
    cause a hard error: never select one arbitrary 'latest' revised sample.
    """
    cutoff = _utc(as_of)
    seen: dict[str, str] = {}
    accepted = []
    for row in rows:
        ident = str(row.get("capture_id") or "")
        raw = row.get("payload_json")
        digest = str(row.get("payload_sha256") or "")
        if not isinstance(raw, str) or sha256(raw.encode()).hexdigest() != digest:
            raise ValueError("invalid archived capture checksum")
        data = json.loads(raw)
        if (not isinstance(data, dict) or data.get("schema_version") != CAPTURE_SCHEMA_VERSION
            or data.get("capture_id") != ident or data.get("production_decision_authority") is not False):
            raise ValueError("invalid archived capture envelope")
        # Reject mismatches between indexed column values and signed payload.
        if any(str(row.get(key)) != str(data.get(key)) for key in ("instrument_id", "horizon", "episode_id")):
            raise ValueError("indexed archive metadata differs from payload")
        available = _utc(datetime.fromisoformat(data["label_available_at"]))
        observed = _utc(datetime.fromisoformat(data["label_observed_at"]))
        if available != observed or available > cutoff:
            raise ValueError("future or inconsistent archived label availability")
        identity = {
            key: data[key] for key in (
                "instrument_id", "horizon", "episode_id",
                "source_feature_reference", "event_observed_at", "regime_model_version",
            )
        }
        if sha256(_json(identity).encode()).hexdigest() != ident:
            raise ValueError("archive capture identity does not match its content")
        original_event = _utc(datetime.fromisoformat(data["event_observed_at"]))
        if original_event > available:
            raise ValueError("archived market event after captured publication")
        indexed_time = datetime.fromisoformat(str(row.get("available_at")).replace(" ", "T"))
        indexed_at = indexed_time.replace(tzinfo=timezone.utc) if indexed_time.tzinfo is None else _utc(indexed_time)
        if abs((indexed_at - available).total_seconds()) > 0.001:
            raise ValueError("indexed archive availability differs from payload")
        if not isinstance(data.get("features"), list) or not data["features"]:
            raise ValueError("archive has no actual feature observations")
        feature_names = set()
        for feature in data["features"]:
            name = feature["name"]
            if not isinstance(name, str) or not name or name in feature_names:
                raise ValueError("duplicate or empty archived feature name")
            feature_names.add(name)
            feature_available = _utc(datetime.fromisoformat(feature["available_at"]))
            feature_observed = _utc(datetime.fromisoformat(feature["observed_at"]))
            if feature_available != available or feature_observed > available:
                raise ValueError("feature captured outside original as-of window")
            if not feature["lineage_references"]:
                raise ValueError("unprovenanced archived feature")
        if ident in seen:
            if seen[ident] != digest:
                raise ValueError("conflicting versions of the same capture ID")
            continue
        seen[ident] = digest
        accepted.append(data)
    return tuple(sorted(accepted, key=lambda x: (x["label_available_at"], x["capture_id"])))
