"""One-shot, offline publication boundary for operator-owned normalized feeds.

No fetching, source licensing decisions, or execution authority lives here.
Run under a single scheduled writer; expose only the output through HTTPS.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
import tempfile
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from .capital_flow_graph import CapitalFlowObservation, CapitalNode
from .event_risk import EventSeverity, MarketEvent
from .product_context import WorldObservation, build_product_context

INPUT_LIMIT = 2_000_000
OUTPUT_LIMIT = 512_000
Text = Annotated[str, Field(min_length=1, max_length=120)]
Identity = Annotated[str, Field(min_length=1, max_length=240)]
Asset = Annotated[str, Field(min_length=1, max_length=32)]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Policy(Contract):
    version: Literal["context-policy-v1"]
    flow_sources: list[Text] = Field(max_length=100)
    world_sources: dict[Text, list[Text]] = Field(max_length=100)

    @field_validator("world_sources")
    @classmethod
    def exact_hosts(cls, sources):
        for hosts in sources.values():
            if not hosts or len(hosts) > 20 or any(
                not host.isascii() or host != host.lower() or "." not in host
                or any(char not in "abcdefghijklmnopqrstuvwxyz0123456789-." for char in host)
                or host.startswith(".") or host.endswith(".") for host in hosts
            ):
                raise ValueError("Exact lowercase source hostnames required")
        return sources


class Flow(Contract):
    observation_id: Identity
    source_node: str
    destination_node: str
    normalized_impulse: float = Field(ge=0, le=1, allow_inf_nan=False)
    observed_at: str
    source: Text
    quality: float = Field(ge=0, le=100, allow_inf_nan=False)
    evidence_reference: Identity


class World(Contract):
    event_id: Identity
    title: Annotated[str, Field(min_length=1, max_length=240)]
    scheduled_at: str
    affected_assets: list[Asset] = Field(min_length=1, max_length=50)
    category: Annotated[str, Field(min_length=1, max_length=60)]
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    source: Text
    source_reference: Annotated[str, Field(min_length=1, max_length=2048)]
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    verified_at: str
    known_at: str
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    expires_at: str
    transmission_channels: list[Annotated[str, Field(min_length=1, max_length=160)]] = Field(max_length=8)


class Inbox(Contract):
    version: Literal["context-inbox-v1"]
    scope: Literal["PUBLIC_MARKET"]
    observed_at: str
    flows: list[Flow] = Field(max_length=10000)
    world: list[World] = Field(max_length=500)


def timestamp(value: str) -> datetime:
    result = datetime.fromisoformat(value)
    if result.utcoffset() is None:
        raise ValueError("Timezone required")
    return result


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def decode(data: bytes):
    if len(data) > INPUT_LIMIT:
        raise ValueError("Input too large")
    def reject_constant(value):
        raise ValueError("Nonfinite JSON constant")
    return json.loads(data, object_pairs_hook=_unique_object, parse_constant=reject_constant)


def compile_context(inbox_data: bytes, policy_data: bytes, *, now: datetime) -> dict:
    """Reject malformed batches. Quarantine unauthorized/stale rows via exporter.

    Policy is a separate operator-controlled file, never a provider assertion.
    The input envelope also expires after 300s, preventing indefinite replay.
    """
    if now.utcoffset() is None:
        raise ValueError("Timezone required")
    inbox = Inbox.model_validate(decode(inbox_data))
    policy = Policy.model_validate(decode(policy_data))
    if not 0 <= (now - timestamp(inbox.observed_at)).total_seconds() < 300:
        raise ValueError("Inbox is stale or future dated")
    flows = [CapitalFlowObservation(
        row.observation_id, CapitalNode(row.source_node), CapitalNode(row.destination_node),
        row.normalized_impulse, None, timestamp(row.observed_at), row.source,
        row.quality, row.evidence_reference,
    ) for row in inbox.flows]
    world = []
    for row in inbox.world:
        url = urlsplit(row.source_reference)
        allowed = (url.scheme == "https" and url.hostname in policy.world_sources.get(row.source, [])
                   and not url.username and not url.password and not url.query and not url.fragment
                   and url.port in (None, 443))
        event = MarketEvent(row.event_id, row.title, timestamp(row.scheduled_at),
            tuple(row.affected_assets), row.category, EventSeverity(row.severity), row.source,
            row.source_reference, row.confidence, timestamp(row.verified_at), timestamp(row.known_at))
        world.append(WorldObservation(event, row.latitude, row.longitude, timestamp(row.expires_at),
                                      tuple(row.transmission_channels), allowed))
    result = build_product_context(flows=flows, world=world, now=now,
                                   public_flow_sources=frozenset(policy.flow_sources))
    # The frontend rejects an edge expiring at the export instant. Drop it here too.
    result["capital"] = [edge for edge in result["capital"] if timestamp(edge["expires_at"]) > now]
    from hashlib import sha256
    result.pop("fingerprint")
    result["fingerprint"] = sha256(json.dumps(result, sort_keys=True, allow_nan=False).encode()).hexdigest()
    if len(encode(result)) > OUTPUT_LIMIT:
        raise ValueError("Public context exceeds proxy bound")
    return result


def encode(context: dict) -> bytes:
    return (json.dumps(context, sort_keys=True, allow_nan=False, ensure_ascii=True) + "\n").encode()


def _read(path: Path) -> bytes:
    with path.open("rb") as stream:
        data = stream.read(INPUT_LIMIT + 1)
    if len(data) > INPUT_LIMIT:
        raise ValueError("Input too large")
    return data


def publish_once(inbox: Path, policy: Path, output: Path, *, now: datetime) -> dict:
    paths = [path.resolve() for path in (inbox, policy, output)]
    if len(set(paths)) != 3 or output.is_symlink():
        raise ValueError("Distinct input, policy and regular output paths required")
    context = compile_context(_read(inbox), _read(policy), now=now)
    return write_public_context(context, output)


def write_public_context(context: dict, output: Path) -> dict:
    """Write a compiled context; callers must keep output separate from inputs."""
    if output.is_symlink():
        raise ValueError("Regular output path required")
    data = encode(context)
    if len(data) > OUTPUT_LIMIT:
        raise ValueError("Public context exceeds proxy bound")
    # Keep the previous file on validation/write failure; its TTL is not extended.
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, prefix=".context-", delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, output)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return {"status": "PUBLISHED", "world_events": len(context["world"]),
            "capital_edges": len(context["capital"]), "expires_at": context["expires_at"],
            "fingerprint": context["fingerprint"]}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inbox", type=Path, required=True)
    parser.add_argument("--policy", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        result = publish_once(args.inbox, args.policy, args.output, now=datetime.now(timezone.utc))
    except (ValueError, ValidationError, OSError, RecursionError):
        # Never print provider payloads, filenames, lineage or validation values.
        print('{"status":"PUBLICATION_FAILED"}', file=sys.stderr)
        return 1
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
