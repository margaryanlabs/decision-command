from __future__ import annotations

import asyncio
import os
import time
from collections import defaultdict
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
from statistics import mean, pstdev

import httpx

from .external_context import ContextObservation

FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
COINGECKO_DEMO_URL = "https://api.coingecko.com/api/v3"
NEWSAPI_URL = "https://newsapi.org/v2/everything"
GDELT_DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
CFTC_TFF_URL = "https://publicreporting.cftc.gov/resource/gpe5-46if.json"

# Slow-moving macro inputs are deliberately separated from market microstructure.
# A missing API key means missing evidence, never a fabricated neutral value.
# DTWEXBGS is a daily series but the H.10 publication can lag the observation date
# by more than a week. Give it a release-aware half-life rather than falsely marking
# an officially current release stale. Freshness decay still shrinks older prints.
FRED_SERIES = {
    "dollar": ("DTWEXBGS", -1.0, 1209600.0),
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

_PROVIDER_CACHE: dict[str, tuple[float, list[ContextObservation]]] = {}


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


async def _cached_provider(
    name: str,
    ttl_seconds: float,
    loader: Callable[[], Awaitable[list[ContextObservation]]],
) -> list[ContextObservation]:
    now = time.monotonic()
    cached = _PROVIDER_CACHE.get(name)
    if cached is not None and now - cached[0] < ttl_seconds:
        return list(cached[1])
    rows = await loader()
    # Do not pin a transient provider failure for the full TTL. Empty results are
    # retried on the next canonical context poll.
    if rows:
        _PROVIDER_CACHE[name] = (now, list(rows))
    return rows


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
            source = f"FRED:{series_id}"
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


def _cftc_positioning_from_rows(rows: list[dict]) -> tuple[float, datetime] | None:
    """Convert weekly CFTC TFF BTC asset-manager positioning into a bounded z-score."""
    points: list[tuple[datetime, float]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        try:
            observed_at = datetime.fromisoformat(str(row["report_date_as_yyyy_mm_dd"]).replace("Z", "+00:00"))
            if observed_at.tzinfo is None:
                observed_at = observed_at.replace(tzinfo=timezone.utc)
            open_interest = float(row["open_interest_all"])
            long_positions = float(row["asset_mgr_positions_long"])
            short_positions = float(row["asset_mgr_positions_short"])
        except (KeyError, TypeError, ValueError):
            continue
        if open_interest <= 0:
            continue
        points.append((observed_at, (long_positions - short_positions) / open_interest))
    points.sort(key=lambda item: item[0])
    if len(points) < 5:
        return None
    impulse = _robust_impulse([value for _, value in points])
    if impulse is None:
        return None
    return impulse, points[-1][0]


async def fetch_cftc_positioning_context() -> list[ContextObservation]:
    """Official CFTC TFF asset-manager positioning for CME Bitcoin futures.

    The public CFTC/Socrata dataset can be queried without an app token at lower
    throttling limits. We poll it very slowly because COT is a weekly release.
    """
    params = {
        "$select": "report_date_as_yyyy_mm_dd,open_interest_all,asset_mgr_positions_long,asset_mgr_positions_short",
        "$where": "market_and_exchange_names like 'BITCOIN%'",
        "$order": "report_date_as_yyyy_mm_dd DESC",
        "$limit": "26",
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(CFTC_TFF_URL, params=params, timeout=10.0)
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError, TypeError):
        return []
    if not isinstance(payload, list):
        return []
    result = _cftc_positioning_from_rows(payload)
    if result is None:
        return []
    impulse, observed_at = result
    return [ContextObservation(
        category="positioning",
        value=impulse,
        observed_at=observed_at,
        source="CFTC:TFF:BTC:asset-manager",
        confidence=0.86,
        reliability=0.97,
        half_life_seconds=1209600.0,
        source_lineage="CFTC:TFF:BTC:asset-manager",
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


def _event_category(event_class: str) -> str:
    # `scheduled_event` is reserved for policy-window style events. Systemic,
    # geopolitical, regulatory and crypto incidents are unscheduled event risk.
    return "scheduled_event" if event_class == "policy" else "geopolitical_event"


def _parse_gdelt_time(raw: object) -> datetime | None:
    text = str(raw or "").strip()
    if not text:
        return None
    candidates = (text, text.replace("Z", "+00:00"))
    for candidate in candidates:
        try:
            parsed = datetime.fromisoformat(candidate)
            return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    for fmt in ("%Y%m%dT%H%M%SZ", "%Y%m%d%H%M%S"):
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return None


def _articles_to_event_context(
    articles: list[dict],
    *,
    source_prefix: str,
    time_fields: tuple[str, ...],
    publisher_fields: tuple[str, ...],
) -> list[ContextObservation]:
    grouped: dict[str, list[tuple[float, datetime, str]]] = defaultdict(list)
    for article in articles:
        if not isinstance(article, dict):
            continue
        text = " ".join(str(article.get(k) or "") for k in ("title", "description"))
        scored = _headline_event_score(text)
        if scored is None:
            continue
        severity, event_class = scored
        published = next((_parse_gdelt_time(article.get(field)) for field in time_fields if article.get(field)), None)
        if published is None:
            continue
        publisher = next((str(article.get(field) or "").strip() for field in publisher_fields if article.get(field)), "unknown")
        grouped[event_class].append((severity, published, publisher))

    observations: list[ContextObservation] = []
    for event_class, rows in grouped.items():
        publishers = {source for _, _, source in rows if source and source != "unknown"}
        if len(publishers) < 2:
            continue
        severity = max(row[0] for row in rows)
        observed_at = max(row[1] for row in rows)
        confidence = _clamp(0.50 + 0.05 * min(4, len(publishers) - 1), 0.0, 0.72)
        lineage = f"{source_prefix}:{event_class}"
        observations.append(ContextObservation(
            category=_event_category(event_class),  # type: ignore[arg-type]
            value=severity,
            observed_at=observed_at,
            source=f"{source_prefix}:{event_class}:{len(publishers)}publishers",
            confidence=confidence,
            reliability=0.74,
            half_life_seconds=7200.0,
            source_lineage=lineage,
        ))
    return observations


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
    if not isinstance(articles, list):
        return []
    return _articles_to_event_context(
        articles,
        source_prefix="NewsAPI",
        time_fields=("publishedAt",),
        publisher_fields=("source_name", "domain"),
    ) if all(not isinstance(row.get("source"), dict) for row in articles if isinstance(row, dict)) else _newsapi_articles_to_event_context(articles)


def _newsapi_articles_to_event_context(articles: list[dict]) -> list[ContextObservation]:
    normalized: list[dict] = []
    for article in articles:
        if not isinstance(article, dict):
            continue
        normalized.append({
            **article,
            "source_name": str(((article.get("source") or {}).get("name")) or "unknown") if isinstance(article.get("source"), dict) else "unknown",
        })
    return _articles_to_event_context(
        normalized,
        source_prefix="NewsAPI",
        time_fields=("publishedAt",),
        publisher_fields=("source_name",),
    )


async def fetch_gdelt_event_context() -> list[ContextObservation]:
    """Free event-risk fallback using GDELT DOC 2.0; no provider key required."""
    params = {
        "query": '(bitcoin OR ethereum OR crypto OR markets OR "Federal Reserve" OR sanctions OR war OR dollar)',
        "mode": "artlist",
        "format": "json",
        "maxrecords": "75",
        "timespan": "6h",
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(GDELT_DOC_URL, params=params, timeout=10.0)
            response.raise_for_status()
            payload = response.json() or {}
    except (httpx.HTTPError, ValueError, TypeError):
        return []
    articles = payload.get("articles") if isinstance(payload, dict) else None
    if not isinstance(articles, list):
        return []
    return _articles_to_event_context(
        articles,
        source_prefix="GDELT",
        time_fields=("seendate", "date", "publishedAt"),
        publisher_fields=("domain", "source", "sourcecountry"),
    )


async def fetch_event_context() -> list[ContextObservation]:
    # Prefer the configured licensed/news provider. If it is missing or yields no
    # corroborated event, fall back to GDELT instead of turning event risk into zero.
    rows = await fetch_news_event_context()
    if rows:
        return rows
    return await fetch_gdelt_event_context()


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
            raw_lineage = row.get("source_lineage") or row.get("primary_source") or row.get("origin_source")
            source_lineage = str(raw_lineage).strip() if raw_lineage is not None and str(raw_lineage).strip() else None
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
    # Provider-aware cache intervals keep the 24/7 worker inside free/demo quotas
    # while preserving appropriate refresh cadence for each source.
    results = await asyncio.gather(
        _cached_provider("fred", 3600.0, fetch_fred_context),
        _cached_provider("coingecko", 600.0, fetch_coingecko_context),
        _cached_provider("cftc", 21600.0, fetch_cftc_positioning_context),
        _cached_provider("events", 600.0, fetch_event_context),
        fetch_json_context(),
        return_exceptions=True,
    )
    out: list[ContextObservation] = []
    for result in results:
        if isinstance(result, list):
            out.extend(result)
    return out
