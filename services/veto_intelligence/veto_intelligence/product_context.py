"""Validated public market context export for Capital Flow and VETO World.

Provider adapters supply normalized observations; this module neither scrapes
unlicensed data nor imports personal portfolio/behavior records.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta
from hashlib import sha256
import json
from math import isfinite
from urllib.parse import urlparse

from .capital_flow_graph import CapitalFlowObservation, CapitalNode, build_capital_flow_graph
from .event_risk import MarketEvent, EventRiskAssessment, EventSeverity


@dataclass(frozen=True, slots=True)
class WorldObservation:
    event: MarketEvent
    latitude: float
    longitude: float
    expires_at: datetime
    transmission_channels: tuple[str, ...]
    public_distribution_allowed: bool = False


def _time(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("Timezone-aware context timestamp required")
    return value


def _number(value, minimum, maximum):
    return not isinstance(value, bool) and isinstance(value, (int, float)) and isfinite(value) and minimum <= value <= maximum


def _public_url(value: str) -> bool:
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.hostname) and not parsed.username and not parsed.password and not parsed.query


def _world_visible(row: WorldObservation, now: datetime) -> bool:
    event = row.event
    return (row.public_distribution_allowed is True and event.event_id and event.title and event.source
        and event.severity in set(EventSeverity) and _public_url(event.source_reference)
        and _number(row.latitude, -90, 90) and _number(row.longitude, -180, 180)
        and _number(event.confidence, 0, 1)
        and _time(event.known_at) <= _time(event.verified_at) <= now
        and 0 <= (now - event.verified_at).total_seconds() <= 86400
        and now < _time(row.expires_at) <= event.verified_at + timedelta(days=1)
        and bool(event.affected_assets) and len(event.affected_assets) <= 50
        and all(isinstance(asset, str) and 0 < len(asset) <= 32 for asset in event.affected_assets)
        and len(row.transmission_channels) <= 8
        and all(isinstance(channel, str) and 0 < len(channel) <= 160 for channel in row.transmission_channels))


def build_product_context(*, flows: list[CapitalFlowObservation], world: list[WorldObservation],
                          now: datetime, public_flow_sources: frozenset[str] = frozenset()) -> dict:
    """Export only explicitly approved public evidence. Duplicate IDs are quarantined.

    Flow impulses are directional nonnegative 0..1 pressure, not USD volume.
    An export expires in at most five minutes; individual events expire sooner.
    """
    _time(now)
    if len(flows) > 10000 or len(world) > 500:
        raise ValueError("Context exceeds bounded publication size")
    flow_ids = [row.observation_id for row in flows]
    accepted_flows = []
    for row in flows:
        if (flow_ids.count(row.observation_id) == 1 and row.observation_id and row.source in public_flow_sources
            and row.source_node in set(CapitalNode) and row.destination_node in set(CapitalNode)
            and row.source_node != row.destination_node and _number(row.normalized_impulse, 0, 1)
            and _number(row.quality, 70, 100) and row.evidence_reference
            and 0 <= (now - _time(row.observed_at)).total_seconds() <= 300):
            accepted_flows.append(row)
    graph = build_capital_flow_graph(accepted_flows, observed_at=now)
    # No raw observation references or unverified dollar-volume sums are public.
    capital = [{"source": str(edge.source_node), "target": str(edge.destination_node),
                "pressure": edge.impulse, "quality": edge.quality, "observations": edge.observations,
                "sources": sorted({row.source for row in accepted_flows
                    if row.source_node == edge.source_node and row.destination_node == edge.destination_node}),
                "expires_at": min(row.observed_at + timedelta(seconds=300) for row in accepted_flows
                    if row.source_node == edge.source_node and row.destination_node == edge.destination_node).isoformat()}
               for edge in graph.edges]
    world_ids = [row.event.event_id for row in world]
    events = []
    for row in world:
        if world_ids.count(row.event.event_id) != 1 or not _world_visible(row, now):
            continue
        event = row.event
        events.append({"id": sha256(event.event_id.encode()).hexdigest(), "title": event.title[:240],
            "latitude": row.latitude, "longitude": row.longitude, "category": event.category[:60],
            "severity": str(event.severity), "source": event.source[:120], "url": event.source_reference,
            "confidence": event.confidence, "known_at": event.known_at.isoformat(),
            "verified_at": event.verified_at.isoformat(), "event_at": _time(event.scheduled_at).isoformat(),
            "expires_at": row.expires_at.isoformat(), "assets": sorted(set(event.affected_assets)),
            "channels": list(row.transmission_channels), "relationship": "POTENTIAL_EXPOSURE_NOT_CAUSAL_PROOF"})
    payload = {"version": "product-context-v1", "scope": "PUBLIC_MARKET", "authority": "CONTEXT_ONLY",
        "observed_at": now.isoformat(), "expires_at": (now + timedelta(minutes=5)).isoformat(),
        "capital": sorted(capital, key=lambda edge: (edge["source"], edge["target"])),
        "world": sorted(events, key=lambda event: event["id"])}
    payload["fingerprint"] = sha256(json.dumps(payload, sort_keys=True, allow_nan=False).encode()).hexdigest()
    return payload


def assess_world_risk(world: list[WorldObservation], *, asset: str, now: datetime) -> EventRiskAssessment:
    """Bridge approved, verified active/upcoming events into existing event-risk input."""
    _time(now)
    ids = [row.event.event_id for row in world]
    rows = [row for row in world if ids.count(row.event.event_id) == 1 and _world_visible(row, now)
            and asset in row.event.affected_assets and _time(row.event.scheduled_at) <= now + timedelta(hours=1)]
    if not rows:
        # Empty world coverage is unobserved, not evidence that the world is safe.
        return EventRiskAssessment(EventSeverity.LOW, None, None, False, False,
                                   ("WORLD_EVIDENCE_UNAVAILABLE",), ())
    rank = {EventSeverity.LOW: 0, EventSeverity.MEDIUM: 1, EventSeverity.HIGH: 2, EventSeverity.CRITICAL: 3}
    row = max(rows, key=lambda row: (rank[row.event.severity], row.event.confidence))
    event = row.event
    return EventRiskAssessment(event.severity, event.event_id,
        (event.scheduled_at - now).total_seconds() / 60, True,
        any(item.event.severity in {EventSeverity.HIGH, EventSeverity.CRITICAL} and item.event.confidence >= .7 for item in rows),
        tuple(item.event.title for item in rows), tuple(sorted({item.event.source_reference for item in rows})))
