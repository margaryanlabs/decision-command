"""USGS seismic facts + separately reviewed VETO asset exposure → public context.

This adapter never derives a market impact, probability or capital flow from a
seismic magnitude. Unreviewed/revised/unmapped events do not enter the atlas.
"""
from __future__ import annotations

import argparse
import asyncio
from collections import Counter
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import sys
from typing import Annotated, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field

from .context_publisher import (
    Asset, Contract, Inbox, Policy, World, _read, compile_context, decode, encode,
    timestamp, write_public_context, INPUT_LIMIT,
)

FEED_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson"
SOURCE = "USGS / VETO exposure review"
EventID = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")]
Epoch = Annotated[int, Field(ge=0, le=253402300799000)]


class SourceModel(BaseModel):
    # Upstream adds unrelated GeoJSON fields. Whitelist only the facts we use.
    model_config = ConfigDict(strict=True, extra="ignore")


class Properties(SourceModel):
    time: Epoch
    updated: Epoch
    status: str
    type: str
    mag: float | None = Field(ge=-5, le=15, allow_inf_nan=False)


class Geometry(SourceModel):
    type: Literal["Point"]
    coordinates: list[float] = Field(min_length=3, max_length=3)


class Feature(SourceModel):
    type: Literal["Feature"]
    id: EventID
    properties: Properties
    geometry: Geometry


class Metadata(SourceModel):
    generated: Epoch
    status: Literal[200]
    count: Annotated[int, Field(ge=0, le=10000)]


class Feed(SourceModel):
    type: Literal["FeatureCollection"]
    metadata: Metadata
    features: list[Feature] = Field(max_length=10000)


class ExposureReview(Contract):
    event_id: EventID
    source_updated_ms: Epoch
    review_id: Annotated[str, Field(min_length=1, max_length=120)]
    evidence_reference: Annotated[str, Field(min_length=1, max_length=240)]
    reviewed_at: str
    expires_at: str
    affected_assets: list[Asset] = Field(min_length=1, max_length=50)
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    evidence_confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    transmission_channels: list[Annotated[str, Field(min_length=1, max_length=130)]] = Field(min_length=1, max_length=8)


class ReviewBook(Contract):
    version: Literal["usgs-exposure-review-v1"]
    reviews: list[ExposureReview] = Field(max_length=500)


def epoch(value: int) -> datetime:
    return datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=value)


def normalize_usgs(feed_data: bytes, reviews_data: bytes, *, now: datetime) -> list[dict]:
    if now.utcoffset() is None:
        raise ValueError("Timezone required")
    feed = Feed.model_validate(decode(feed_data))
    reviews = ReviewBook.model_validate(decode(reviews_data))
    if feed.metadata.count != len(feed.features):
        raise ValueError("Truncated or inconsistent feed")
    generated = epoch(feed.metadata.generated)
    if not 0 <= (now - generated).total_seconds() < 300:
        raise ValueError("Stale or future feed")
    ids = Counter(feature.id for feature in feed.features)
    review_ids = Counter(review.event_id for review in reviews.reviews)
    if any(count != 1 for count in review_ids.values()):
        raise ValueError("Conflicting event reviews")
    review_map = {review.event_id: review for review in reviews.reviews}
    result = []
    for feature in feed.features:
        review = review_map.get(feature.id)
        properties = feature.properties
        if (ids[feature.id] != 1 or review is None or properties.status != "reviewed"
            or properties.type != "earthquake" or properties.mag is None
            or properties.updated != review.source_updated_ms):
            continue
        occurred, updated = epoch(properties.time), epoch(properties.updated)
        reviewed, expires = timestamp(review.reviewed_at), timestamp(review.expires_at)
        if (not occurred <= updated <= generated or not updated <= reviewed <= now
            or not now < expires <= reviewed + timedelta(hours=24)
            or not 0 <= (now - occurred).total_seconds() < 86400):
            continue
        # Refreshing the feed must not extend the lifetime of either fact or review.
        expiry = min(expires, occurred + timedelta(hours=24))
        lon, lat, depth = feature.geometry.coordinates
        from math import isfinite
        if not all(isfinite(value) for value in (lon, lat, depth)) or not -180 <= lon <= 180 or not -90 <= lat <= 90:
            raise ValueError("Invalid coordinates")
        review_fingerprint = sha256(encode(review.model_dump())).hexdigest()
        row = World(
            event_id=f"USGS:{feature.id}:{review_fingerprint}",
            title=f"USGS earthquake M{properties.mag:g} · VETO-reviewed exposure",
            scheduled_at=occurred.isoformat(), affected_assets=review.affected_assets,
            category="NATURAL_HAZARD", severity=review.severity, source=SOURCE,
            source_reference=f"https://earthquake.usgs.gov/earthquakes/eventpage/{feature.id}",
            confidence=review.evidence_confidence, known_at=reviewed.isoformat(), verified_at=reviewed.isoformat(),
            latitude=lat, longitude=lon, expires_at=expiry.isoformat(),
            transmission_channels=[f"VETO reviewed: {channel}" for channel in review.transmission_channels],
        )
        result.append(row.model_dump())
    return result


async def fetch_usgs(client: httpx.AsyncClient) -> bytes:
    """Fixed source, no redirects or links from feed; bound decoded body and wall time."""
    async with asyncio.timeout(10):
        async with client.stream("GET", FEED_URL, follow_redirects=False, timeout=5,
                                 headers={"Accept": "application/geo+json, application/json"}) as response:
            if response.status_code != 200:
                raise ValueError("USGS response unavailable")
            content_type = response.headers.get("content-type", "").split(";", 1)[0].lower().strip()
            if content_type not in {"application/json", "application/geo+json"}:
                raise ValueError("Unexpected feed content type")
            body = bytearray()
            async for chunk in response.aiter_bytes():
                if len(body) + len(chunk) > INPUT_LIMIT:
                    raise ValueError("Feed too large")
                body.extend(chunk)
            return bytes(body)


async def collect_once(*, policy_path: Path, reviews_path: Path, output: Path,
                       flows_path: Path | None = None, transport=None, clock=None) -> dict:
    paths = [policy_path, reviews_path, output] + ([flows_path] if flows_path else [])
    if len({path.resolve() for path in paths}) != len(paths) or output.is_symlink():
        raise ValueError("Distinct input and regular output paths required")
    policy_data, review_data = _read(policy_path), _read(reviews_path)
    policy = Policy.model_validate(decode(policy_data))
    ReviewBook.model_validate(decode(review_data))
    if "earthquake.usgs.gov" not in policy.world_sources.get(SOURCE, []):
        raise ValueError("USGS publication has not been approved")
    # Read local Capital evidence before the request; validate its original TTL after it.
    flows_data = _read(flows_path) if flows_path else None
    async with httpx.AsyncClient(trust_env=False, transport=transport) as client:
        feed_data = await fetch_usgs(client)
    now = clock() if clock is not None else datetime.now(timezone.utc)
    world = normalize_usgs(feed_data, review_data, now=now)
    flows = []
    if flows_data is not None:
        prior = Inbox.model_validate(decode(flows_data))
        if prior.world or not 0 <= (now - timestamp(prior.observed_at)).total_seconds() < 300:
            raise ValueError("Expected fresh capital-only inbox")
        flows = [flow.model_dump() for flow in prior.flows]
    inbox = {"version": "context-inbox-v1", "scope": "PUBLIC_MARKET",
             "observed_at": now.isoformat(), "world": world, "flows": flows}
    context = compile_context(encode(inbox), policy_data, now=now)
    # Never retain old World rows when a successful authoritative snapshot omits them.
    return write_public_context(context, output)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--policy", type=Path, required=True)
    parser.add_argument("--reviews", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--flows", type=Path)
    args = parser.parse_args(argv)
    try:
        result = asyncio.run(collect_once(policy_path=args.policy, reviews_path=args.reviews,
                                         output=args.output, flows_path=args.flows))
    except (ValueError, OSError, httpx.HTTPError, TimeoutError, RecursionError):
        print('{"status":"CONTEXT_COLLECTION_FAILED"}', file=sys.stderr)
        return 1
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
