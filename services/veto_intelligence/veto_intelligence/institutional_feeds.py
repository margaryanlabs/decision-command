from __future__ import annotations

import asyncio
import os
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean, pstdev

import httpx

from .external_context import ContextObservation

FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
COINGECKO_DEMO_URL = "https://api.coingecko.com/api/v3"
NEWSAPI_URL = "https://newsapi.org/v2/everything"

# Slow-moving macro inputs are deliberately separated from market microstructure.
# A missing API key means missing evidence, never a fabricated neutral value.
FRED_SERIES = {
    "dollar": ("DTWEXBGS", -1.0, 172800.0),
    "real_yield": ("DFII10", -1.0, 172800.0),
    "financial_conditions": ("NFCI", -1.0, 604800.0),
    "macro": ("DFF", -1.0, 172800.0),
}

# News can only change event-risk. It is never translated directly into LONG/SHORT.
_EVENT_TERMS: dict[str, tuple[float, tuple[str, ...]]] = {
    "systemic": (0.95, ("bank run", "systemic risk", "capital controls", "sovereign default", "exchange insolvency")),
    "war": (0.90, ("invasion", "missile strike", "airstrike", "declaration of war", "military attack")),
    "policy": (0.78, ("emergency rate", "emergency meeting", "unexpected rate hike", "unexpected rate cut", "currency intervention")),
    "regulatory": (0.72, ("trading ban", "asset freeze", "new sanctions", "emergency sanctions", "sec lawsuit")),
    "crypto": (0.82, ("stablecoin depeg", "exchange hack", "bridge exploit", "withdrawals halted", "liquidation cascade")),
}


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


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
    return _clamp(z, -6.0, 6.0)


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
            source=f"FRED:{series_id}"
            return ContextObservation(
                category=category,  # type: ignore[arg-type]
                value=impulse * direction,
                observed_at=observed_at,
                source=source,
                confidence=0.88,
                reliability=0.95,
                half_life_seconds=half_life,
                source_lineage=source,
            )

        rows = await asyncio.gather(*(one(category, spec) for category, spec in FRED_SERIES.items()))
        observations.extend(row for row in rows if row is not None)
    return observations


async def fetch_coingecko_context(*, api_key: str | None = None) -> list[ContextObservation]:
    """Broad crypto risk/liquidity impulse from CoinGecko global aggregates.

    This is intentionally a slow flow proxy, not a price signal. Global market-cap and
    volume change are bounded before entering the independent `flow` family.
    """
    key = (api_key or os.getenv("COINGECKO_API_KEY") or "").strip()
    if not key:
        return []
    headers = {"User-Agent": "VETO-Intelligence/0.1", "x-cg-demo-api-key": key}
    try:
        async with httpx.AsyncClient(headers=headers) as client:
            response = await client.get(f"{COINGECKO_DEMO_URL}/global", timeout=8.0)
            response.raise_for_status()
            data = (response.json() or {}).get("data") or {}
    except (httpx.HTTPError, ValueError, TypeError):
        return []
    try:
        market_change = float(data.get("market_cap_change_percentage_24h_usd") or 0.0)
        volume_change = float(data.get("volume_change_percentage_24h_usd") or 0.0)
        updated_at = datetime.fromtimestamp(float(data.get("updated_at") or 0.0), tz=timezone.utc)
    except (TypeError, ValueError, OSError):
        return []
    if updated_at.year < 2020:
        return []
    # Proxy is deliberately bounded and lower confidence than true institutional flow data.
    impulse = _clamp((0.62 * market_change + 0.38 * volume_change) / 2.0, -4.0, 4.0)
    return [ContextObservation(
        category="flow",
        value=impulse,
        observed_at=updated_at,
        source="CoinGecko:global",
        confidence=0.66,
        reliability=0.82,
        half_life_seconds=3600.0,
        source_lineage="CoinGecko:global",
    )]


def _headline_event_score(text: str) -> tuple[float, str] | None:
    lowered = text.lower()
    best: tuple[float, str] | None = None
    for event_class, (severity, terms) in _EVENT_TERMS.items():
        if any(term in lowered for term in terms):
            candidate = (severity, event_class)
            if best is None or candidate[0] > best[0]:
                best = candidate
    return best


async def fetch_news_event_context(*, api_key: str | None = None, now: datetime | None = None) -> list[ContextObservation]:
    """Detect event risk from recent NewsAPI headlines.

    Publisher diversity is only nominal corroboration because syndicated stories
    may share one upstream origin. The aggregated NewsAPI event class is therefore
    exported as a single source lineage and receives a conservative confidence cap.
    Directionality is never inferred here.
    """
    key = (api_key or os.getenv("NEWSAPI_KEY") or "").strip()
    if not key:
        return []
    now = now or datetime.now(timezone.utc)
    query = '(crypto OR bitcoin OR ethereum OR markets OR "Federal Reserve" OR sanctions OR war OR oil OR dollar)'
    params = {
        "q": query,
        "from": (now - timedelta(hours=6)).isoformat(),
        "language": "en",
        "sortBy": "publishedAt",
        "pageSize": 60,
        "apiKey": key,
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(NEWSAPI_URL, params=params, timeout=8.0)
            response.raise_for_status()
            articles = (response.json() or {}).get("articles") or []
    except (httpx.HTTPError, ValueError, TypeError):
        return []

    grouped: dict[str, list[tuple[float, datetime, str]]] = defaultdict(list)
    for article in articles:
        if not isinstance(article, dict):
            continue
        text = " ".join(str(article.get(k) or "") for k in ("title", "description"))
        scored = _headline_event_score(text)
        if scored is None:
            continue
        severity, event_class = scored
        try:
            published = datetime.fromisoformat(str(article.get("publishedAt") or "").replace("Z", "+00:00"))
        except ValueError:
            continue
        source = str(((article.get("source") or {}).get("name")) or "unknown")
        grouped[event_class].append((severity, published, source))

    observations: list[ContextObservation] = []
    for event_class, rows in grouped.items():
        publishers = {source for _, _, source in rows}
        # One publisher remains insufficient. Two publishers establish a credible
        # event window, but do not prove upstream independence.
        if len(publishers) < 2:
            continue
        severity = max(row[0] for row in rows)
        observed_at = max(row[1] for row in rows)
        confidence = _clamp(0.52 + 0.05 * min(4, len(publishers) - 1), 0.0, 0.76)
        lineage=f"NewsAPI:{event_class}"
        observations.append(ContextObservation(
            category="geopolitical_event" if event_class in {"war", "regulatory", "systemic"} else "scheduled_event",
            value=severity,
            observed_at=observed_at,
            source=f"NewsAPI:{event_class}:{len(publishers)}publishers",
            confidence=confidence,
            reliability=0.76,
            half_life_seconds=7200.0,
            source_lineage=lineage,
        ))
    return observations


async def fetch_json_context(url: str | None = None) -> list[ContextObservation]:
    """Read normalized positioning/flow/event observations from an operator-owned gateway.

    The gateway may provide source_lineage (or primary_source/origin_source) to
    identify the real upstream origin separately from the transport/provider.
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
            raw_lineage=row.get("source_lineage") or row.get("primary_source") or row.get("origin_source")
            source_lineage=str(raw_lineage).strip() if raw_lineage is not None and str(raw_lineage).strip() else None
            out.append(ContextObservation(
                category=row["category"],
                value=float(row["value"]),
                observed_at=observed_at,
                source=str(row.get("source") or "external-gateway"),
                confidence=float(row.get("confidence", 0.75)),
                reliability=float(row.get("reliability", 0.8)),
                half_life_seconds=float(row.get("half_life_seconds", 3600.0)),
                source_lineage=source_lineage,
            ))
        except (TypeError, ValueError, KeyError):
            continue
    return out


async def fetch_institutional_context() -> list[ContextObservation]:
    results = await asyncio.gather(
        fetch_fred_context(),
        fetch_coingecko_context(),
        fetch_news_event_context(),
        fetch_json_context(),
        return_exceptions=True,
    )
    out: list[ContextObservation] = []
    for result in results:
        if isinstance(result, list):
            out.extend(result)
    return out
