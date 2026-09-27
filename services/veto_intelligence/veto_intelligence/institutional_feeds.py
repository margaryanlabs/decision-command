from __future__ import annotations

import asyncio
import os
import time
import xml.etree.ElementTree as ET
from collections import defaultdict
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from statistics import mean, pstdev

import httpx

from .external_context import ContextObservation

FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
FRED_RELEASES_URL = "https://api.stlouisfed.org/fred/releases"
FRED_RELEASE_DATES_URL = "https://api.stlouisfed.org/fred/release/dates"
COINGECKO_DEMO_URL = "https://api.coingecko.com/api/v3"
NEWSAPI_URL = "https://newsapi.org/v2/everything"
GDELT_DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
GOOGLE_NEWS_RSS_URL = "https://news.google.com/rss/search"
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

# High-impact US macro releases tracked through FRED's official release
# calendar. FRED's API exposes dates rather than intraday release times, so this
# layer deliberately expresses *day-level* scheduled risk and never claims an
# exact minute. A successful clear scan is negative evidence for this tracked
# calendar only; provider failure remains missing evidence.
_SCHEDULED_RELEASE_TERMS: dict[str, float] = {
    "federal open market committee": 0.96,
    "employment situation": 0.94,
    "consumer price index": 0.92,
    "personal income and outlays": 0.86,
    "producer price index": 0.82,
    "gross domestic product": 0.80,
    "job openings and labor turnover": 0.76,
    "advance monthly sales for retail and food services": 0.74,
}

# News can only change event-risk. It is never translated directly into LONG/SHORT.
_EVENT_TERMS: dict[str, tuple[float, tuple[str, ...]]] = {
    "systemic": (0.95, ("bank run", "systemic risk", "capital controls", "sovereign default", "exchange insolvency")),
    "war": (0.90, ("invasion", "missile strike", "airstrike", "declaration of war", "military attack")),
    "policy": (0.78, ("emergency rate", "emergency meeting", "unexpected rate hike", "unexpected rate cut", "currency intervention")),
    "regulatory": (0.72, ("trading ban", "asset freeze", "new sanctions", "emergency sanctions", "sec lawsuit")),
    "crypto": (0.82, ("stablecoin depeg", "exchange hack", "bridge exploit", "withdrawals halted", "liquidation cascade")),
}

_GDELT_EVENT_QUERY = (
    '("bank run" OR "systemic risk" OR "capital controls" OR "sovereign default" '
    'OR "exchange insolvency" OR invasion OR "missile strike" OR airstrike '
    'OR "declaration of war" OR "military attack" OR "trading ban" OR "asset freeze" '
    'OR "new sanctions" OR "emergency sanctions" OR "stablecoin depeg" '
    'OR "exchange hack" OR "bridge exploit" OR "withdrawals halted" '
    'OR "liquidation cascade")'
)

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
    *,
    min_rows_to_cache: int = 1,
) -> list[ContextObservation]:
    now = time.monotonic()
    cached = _PROVIDER_CACHE.get(name)
    if cached is not None and now - cached[0] < ttl_seconds:
        return list(cached[1])
    rows = await loader()
    # Do not pin a transient or partial provider result for the full TTL.
    # Providers such as FRED represent multiple independent categories; if one
    # request fails, cache-miss semantics must allow the next canonical poll to
    # repair coverage instead of freezing a partial snapshot for an hour.
    if len(rows) >= max(1, min_rows_to_cache):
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


def _scheduled_release_severity(name: str) -> float | None:
    lowered = name.strip().lower()
    matches = [severity for term, severity in _SCHEDULED_RELEASE_TERMS.items() if term in lowered]
    return max(matches) if matches else None


def _calendar_clear_observation(*, now: datetime, tracked: int, successful: int) -> ContextObservation | None:
    required = min(3, tracked)
    if tracked <= 0 or successful < required:
        return None
    return ContextObservation(
        category="scheduled_event",
        value=0.0,
        observed_at=now,
        source=f"FRED:release-calendar:clear-72h:{successful}/{tracked}",
        confidence=0.78,
        reliability=0.95,
        half_life_seconds=7200.0,
        source_lineage="FRED:release-calendar:monitor",
    )


async def fetch_fred_scheduled_event_context(
    *,
    api_key: str | None = None,
    now: datetime | None = None,
) -> list[ContextObservation]:
    """Monitor high-impact scheduled US releases from FRED's official calendar.

    The FRED API documents future release dates when
    include_release_dates_with_no_data=true. It does not provide reliable
    intraday release time through this endpoint, so same-day risk remains
    conservative for the full UTC day rather than inventing a timestamp.
    """
    key = (api_key or os.getenv("VETO_FRED_API_KEY") or "").strip()
    if not key:
        return []
    now = now or datetime.now(timezone.utc)

    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(
                FRED_RELEASES_URL,
                params={"api_key": key, "file_type": "json", "limit": 1000},
                timeout=8.0,
            )
            response.raise_for_status()
            payload = response.json() or {}
            releases = payload.get("releases") if isinstance(payload, dict) else None
            if not isinstance(releases, list):
                return []

            tracked: list[tuple[int, str, float]] = []
            for release in releases:
                if not isinstance(release, dict):
                    continue
                try:
                    release_id = int(release["id"])
                    release_name = str(release["name"])
                except (KeyError, TypeError, ValueError):
                    continue
                severity = _scheduled_release_severity(release_name)
                if severity is not None:
                    tracked.append((release_id, release_name, severity))

            async def release_dates(item: tuple[int, str, float]):
                release_id, release_name, severity = item
                try:
                    result = await client.get(
                        FRED_RELEASE_DATES_URL,
                        params={
                            "release_id": release_id,
                            "api_key": key,
                            "file_type": "json",
                            "include_release_dates_with_no_data": "true",
                            "sort_order": "desc",
                            "limit": 24,
                        },
                        timeout=8.0,
                    )
                    result.raise_for_status()
                    body = result.json() or {}
                    rows = body.get("release_dates") if isinstance(body, dict) else None
                    if not isinstance(rows, list):
                        return None
                    return release_id, release_name, severity, rows
                except (httpx.HTTPError, ValueError, TypeError):
                    return None

            results = await asyncio.gather(*(release_dates(item) for item in tracked))
    except (httpx.HTTPError, ValueError, TypeError):
        return []

    observations: list[ContextObservation] = []
    successful = 0
    for result in results:
        if result is None:
            continue
        successful += 1
        release_id, release_name, severity, rows = result
        for row in rows:
            if not isinstance(row, dict):
                continue
            try:
                scheduled_day = datetime.fromisoformat(str(row["date"])).date()
            except (KeyError, TypeError, ValueError):
                continue
            days_until = (scheduled_day - now.date()).days
            if not 0 <= days_until <= 2:
                continue
            decay = (1.0, 0.65, 0.35)[days_until]
            observations.append(ContextObservation(
                category="scheduled_event",
                value=round(severity * decay, 4),
                observed_at=now,
                source=f"FRED:release-calendar:{release_name}:{scheduled_day.isoformat()}",
                confidence=0.90,
                reliability=0.97,
                half_life_seconds=7200.0,
                source_lineage=f"FRED:release-calendar:{release_id}:{scheduled_day.isoformat()}",
            ))

    if observations:
        return observations
    clear = _calendar_clear_observation(
        now=now,
        tracked=len(tracked),
        successful=successful,
    )
    return [] if clear is None else [clear]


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
    """Free high-impact event monitor using GDELT DOC 2.0.

    The query intentionally mirrors the explicit event classifier instead of
    broad market words. Provider/request failures remain missing evidence and
    are emitted as telemetry rather than silently looking like a clear window.
    """
    params = {
        "query": _GDELT_EVENT_QUERY,
        "mode": "artlist",
        "format": "json",
        "maxrecords": "100",
        "timespan": "6h",
        "sort": "datedesc",
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(GDELT_DOC_URL, params=params, timeout=4.0)
            response.raise_for_status()
            payload = response.json() or {}
    except httpx.HTTPStatusError as exc:
        print(
            "gdelt-event-monitor request error: "
            f"status={exc.response.status_code} phase=http_status"
        )
        return []
    except httpx.HTTPError as exc:
        print(
            "gdelt-event-monitor request error: "
            f"type={type(exc).__name__} phase=http"
        )
        return []
    except (ValueError, TypeError) as exc:
        print(
            "gdelt-event-monitor request error: "
            f"type={type(exc).__name__} phase=json"
        )
        return []

    articles = payload.get("articles") if isinstance(payload, dict) else None
    if not isinstance(articles, list):
        print(
            "gdelt-event-monitor invalid payload: "
            f"type={type(payload).__name__} has_articles={isinstance(payload, dict) and 'articles' in payload}"
        )
        return []

    risk_rows = _articles_to_event_context(
        articles,
        source_prefix="GDELT",
        time_fields=("seendate", "date", "publishedAt"),
        publisher_fields=("domain", "source", "sourcecountry"),
    )
    has_geo_risk = any(row.category == "geopolitical_event" for row in risk_rows)
    publishers = {
        str(article.get("domain") or article.get("source") or "").strip().lower()
        for article in articles
        if isinstance(article, dict)
        and str(article.get("domain") or article.get("source") or "").strip()
    }

    # A successful zero-result query is not enough to prove broad news coverage,
    # so we do not manufacture neutral evidence from it. When the high-impact
    # query returns a diverse set of articles but no two-publisher cluster survives
    # classification, the state remains missing/fail-closed rather than clear.
    if not has_geo_risk:
        print(
            "gdelt-event-monitor observed-no-corroborated-risk: "
            f"articles={len(articles)} publishers={len(publishers)}"
        )
    return risk_rows


def _google_news_rss_articles(xml_text: str) -> list[dict]:
    """Normalize Google News RSS items into the shared event article contract."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []
    out: list[dict] = []
    for item in root.findall(".//item"):
        title = (item.findtext("title") or "").strip()
        published_raw = (item.findtext("pubDate") or "").strip()
        source_node = item.find("source")
        source = ""
        if source_node is not None and source_node.text:
            source = source_node.text.strip()
        if not title or not published_raw:
            continue
        try:
            published = parsedate_to_datetime(published_raw)
            if published.tzinfo is None:
                published = published.replace(tzinfo=timezone.utc)
        except (TypeError, ValueError, OverflowError):
            continue
        out.append({
            "title": title,
            "publishedAt": published.astimezone(timezone.utc).isoformat(),
            "source_name": source or "unknown",
        })
    return out


def _fresh_event_articles(
    articles: list[dict],
    *,
    now: datetime,
    window_hours: float = 6.0,
) -> list[dict]:
    cutoff = now - timedelta(hours=window_hours)
    fresh: list[dict] = []
    for article in articles:
        published = _parse_gdelt_time(article.get("publishedAt"))
        if published is None:
            continue
        if cutoff <= published <= now + timedelta(minutes=5):
            fresh.append(article)
    return fresh


def _rss_monitored_clear(
    *,
    now: datetime,
    fresh_articles: list[dict],
) -> ContextObservation | None:
    # A clear state is valid only when the successful fresh window contains no
    # explicit classifier hit at all. One uncorroborated high-impact headline is
    # enough to remain fail-closed/missing.
    hits = 0
    publishers: set[str] = set()
    for article in fresh_articles:
        publisher = str(article.get("source_name") or "").strip().lower()
        if publisher and publisher != "unknown":
            publishers.add(publisher)
        text = " ".join(str(article.get(k) or "") for k in ("title", "description"))
        scored = _headline_event_score(text)
        if scored is not None and _event_category(scored[1]) == "geopolitical_event":
            hits += 1
    if hits:
        return None
    return ContextObservation(
        category="geopolitical_event",
        value=0.0,
        observed_at=now,
        source=f"GoogleNewsRSS:monitored-clear:6h:{len(publishers)}publishers",
        confidence=0.50,
        reliability=0.72,
        half_life_seconds=900.0,
        source_lineage="GoogleNewsRSS:monitored-clear",
    )


async def fetch_google_news_event_context() -> list[ContextObservation]:
    """Keyless event-risk fallback using Google News RSS search.

    Google News is treated as an aggregator transport. Corroboration still
    requires distinct original publishers from RSS <source> values, and the
    resulting lineage is one GoogleNewsRSS event-class source.
    """
    now = datetime.now(timezone.utc)
    params = {
        "q": f"{_GDELT_EVENT_QUERY} when:6h",
        "hl": "en-US",
        "gl": "US",
        "ceid": "US:en",
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.1"}) as client:
            response = await client.get(GOOGLE_NEWS_RSS_URL, params=params, timeout=8.0)
            response.raise_for_status()
            articles = _google_news_rss_articles(response.text)
            fresh_articles = _fresh_event_articles(articles, now=now, window_hours=6.0)
    except httpx.HTTPStatusError as exc:
        print(
            "google-news-event-monitor request error: "
            f"status={exc.response.status_code} phase=http_status"
        )
        return []
    except httpx.HTTPError as exc:
        print(
            "google-news-event-monitor request error: "
            f"type={type(exc).__name__} phase=http"
        )
        return []
    if not articles:
        # Valid empty RSS still proves the explicit high-impact query completed.
        # This is monitored negative evidence for this taxonomy/window only.
        print("google-news-event-monitor valid-empty-rss")
        clear = _rss_monitored_clear(now=now, fresh_articles=[])
        return [] if clear is None else [clear]

    rows = _articles_to_event_context(
        fresh_articles,
        source_prefix="GoogleNewsRSS",
        time_fields=("publishedAt",),
        publisher_fields=("source_name",),
    )
    if any(row.category == "geopolitical_event" for row in rows):
        return rows

    clear = _rss_monitored_clear(now=now, fresh_articles=fresh_articles)
    publishers = {
        str(article.get("source_name") or "").strip().lower()
        for article in fresh_articles
        if str(article.get("source_name") or "").strip()
    }
    if clear is not None:
        print(
            "google-news-event-monitor monitored-clear: "
            f"fresh_articles={len(fresh_articles)} publishers={len(publishers)}"
        )
        return [clear]

    print(
        "google-news-event-monitor uncorroborated-risk: "
        f"fresh_articles={len(fresh_articles)} publishers={len(publishers)}"
    )
    return []


async def _run_event_provider(
    name: str,
    loader: Callable[[], Awaitable[list[ContextObservation]]],
) -> list[ContextObservation]:
    try:
        rows = await loader()
    except Exception as exc:
        print(
            "event-provider error: "
            f"provider={name} type={type(exc).__name__}"
        )
        return []
    print(f"event-provider result: provider={name} rows={len(rows)}")
    return rows


async def fetch_event_context() -> list[ContextObservation]:
    # Run providers independently; every unexpected failure is named in runtime
    # telemetry instead of being swallowed by gather(return_exceptions=True).
    results = await asyncio.gather(
        _run_event_provider("newsapi", fetch_news_event_context),
        _run_event_provider("gdelt", fetch_gdelt_event_context),
        _run_event_provider("google-news-rss", fetch_google_news_event_context),
    )
    rows: list[ContextObservation] = []
    for result in results:
        rows.extend(result)
    return rows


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
        _cached_provider(
            "fred",
            3600.0,
            fetch_fred_context,
            min_rows_to_cache=len(FRED_SERIES),
        ),
        _cached_provider("fred-calendar", 3600.0, fetch_fred_scheduled_event_context),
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
