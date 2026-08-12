from __future__ import annotations

import asyncio
import os
from datetime import datetime, timezone
from statistics import mean, pstdev

import httpx

from .external_context import ContextObservation

FRED_URL = "https://api.stlouisfed.org/fred/series/observations"

# Slow-moving macro inputs are deliberately separated from market microstructure.
# A missing API key means missing evidence, never a fabricated neutral value.
FRED_SERIES = {
    "dollar": ("DTWEXBGS", -1.0, 172800.0),
    "real_yield": ("DFII10", -1.0, 172800.0),
    "financial_conditions": ("NFCI", -1.0, 604800.0),
    "macro": ("DFF", -1.0, 172800.0),
}


def _robust_impulse(values: list[float]) -> float | None:
    clean = [x for x in values if isinstance(x, (int, float))]
    if len(clean) < 5:
        return None
    history = clean[:-1][-30:]
    if len(history) < 4:
        return None
    sigma = pstdev(history)
    if sigma <= 1e-12:
        return 0.0
    z = (clean[-1] - mean(history)) / sigma
    return max(-6.0, min(6.0, z))


async def _fetch_fred_series(client: httpx.AsyncClient, api_key: str, series_id: str) -> tuple[list[float], datetime] | None:
    response = await client.get(
        FRED_URL,
        params={
            "series_id": series_id,
            "api_key": api_key,
            "file_type": "json",
            "sort_order": "desc",
            "limit": 40,
        },
        timeout=8.0,
    )
    response.raise_for_status()
    payload = response.json()
    rows = list(reversed(payload.get("observations") or []))
    parsed: list[tuple[float, datetime]] = []
    for row in rows:
        raw = row.get("value")
        if raw in (None, "."):
            continue
        try:
            value = float(raw)
            observed = datetime.fromisoformat(str(row["date"])).replace(tzinfo=timezone.utc)
        except (TypeError, ValueError, KeyError):
            continue
        parsed.append((value, observed))
    if not parsed:
        return None
    return [value for value, _ in parsed], parsed[-1][1]


async def fetch_fred_context(*, api_key: str | None = None) -> list[ContextObservation]:
    key = (api_key or os.getenv("VETO_FRED_API_KEY") or "").strip()
    if not key:
        return []
    observations: list[ContextObservation] = []
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
        async def one(category: str, spec: tuple[str, float, float]):
            series_id, direction, half_life = spec
            try:
                result = await _fetch_fred_series(client, key, series_id)
            except (httpx.HTTPError, ValueError):
                return None
            if result is None:
                return None
            values, observed_at = result
            impulse = _robust_impulse(values)
            if impulse is None:
                return None
            return ContextObservation(
                category=category,  # type: ignore[arg-type]
                value=impulse * direction,
                observed_at=observed_at,
                source=f"FRED:{series_id}",
                confidence=0.88,
                reliability=0.95,
                half_life_seconds=half_life,
            )

        rows = await asyncio.gather(*(one(category, spec) for category, spec in FRED_SERIES.items()))
        observations.extend(row for row in rows if row is not None)
    return observations


async def fetch_json_context(url: str | None = None) -> list[ContextObservation]:
    """Read normalized positioning/flow/event observations from an operator-owned gateway.

    The gateway contract is intentionally tiny: a JSON array of objects with category,
    value, observed_at, source, confidence, reliability and half_life_seconds. This lets
    VETO ingest licensed news/positioning vendors without hard-coding vendor secrets in
    the worker or trusting arbitrary headline text directly.
    """
    endpoint = (url or os.getenv("VETO_EXTERNAL_CONTEXT_URL") or "").strip()
    if not endpoint:
        return []
    async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
        response = await client.get(endpoint, timeout=8.0)
        response.raise_for_status()
        payload = response.json()
    if not isinstance(payload, list):
        raise ValueError("external context gateway must return a JSON array")
    out: list[ContextObservation] = []
    allowed = {"macro", "dollar", "real_yield", "financial_conditions", "positioning", "flow", "scheduled_event", "geopolitical_event"}
    for row in payload[:200]:
        if not isinstance(row, dict) or row.get("category") not in allowed:
            continue
        try:
            observed_at = datetime.fromisoformat(str(row["observed_at"]).replace("Z", "+00:00"))
            out.append(ContextObservation(
                category=row["category"],
                value=float(row["value"]),
                observed_at=observed_at,
                source=str(row.get("source") or "external-gateway"),
                confidence=float(row.get("confidence", 0.75)),
                reliability=float(row.get("reliability", 0.8)),
                half_life_seconds=float(row.get("half_life_seconds", 3600.0)),
            ))
        except (TypeError, ValueError, KeyError):
            continue
    return out


async def fetch_institutional_context() -> list[ContextObservation]:
    results = await asyncio.gather(fetch_fred_context(), fetch_json_context(), return_exceptions=True)
    out: list[ContextObservation] = []
    for result in results:
        if isinstance(result, list):
            out.extend(result)
    return out
