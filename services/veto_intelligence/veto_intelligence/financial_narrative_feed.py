from __future__ import annotations

import asyncio
import hashlib
import re
from math import log, sqrt
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping, Sequence
from urllib.parse import urlparse

import httpx

from .multimodel_evidence import ModelEvidence
from .narrative_provider import FinancialNarrativeAssessment, normalize_financial_narrative

GDELT_DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
FINGPT_NEWS_FEED_VERSION = "fingpt-multisource-feed-v5-evidence-confidence"
MAX_DOCUMENTS = 8
RSS_CACHE_SECONDS = 60
GDELT_FAILURE_COOLDOWN_SECONDS = 15 * 60
RSS_FEEDS = (
    ("Cointelegraph", "https://cointelegraph.com/rss"),
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
    ("Decrypt", "https://decrypt.co/feed"),
)
MAX_HEADLINE_CHARS = 600

_RSS_CACHE: dict[str, tuple[datetime, str]] = {}
_RSS_FETCH_LOCK = asyncio.Lock()
_GDELT_COOLDOWN_UNTIL: datetime | None = None

_SYMBOL_QUERY = {
    "BTC": '(bitcoin OR "BTC crypto")',
    "ETH": '(ethereum OR ether OR "ETH crypto")',
    "SOL": '(solana OR "SOL crypto")',
    "BNB": '("BNB Chain" OR binance OR "BNB crypto")',
    "XRP": '(xrp OR ripple)',
    "DOGE": '(dogecoin OR doge)',
    "AVAX": '(avalanche OR "AVAX crypto")',
    "LINK": '(chainlink OR "LINK crypto")',
    "SUI": '("Sui blockchain" OR "SUI crypto")',
    "AAVE": '(aave OR "AAVE crypto")',
}

_SYMBOL_KEYWORDS = {
    "BTC": ("bitcoin", "btc"),
    "ETH": ("ethereum", "ether", "eth"),
    "SOL": ("solana", "sol"),
    "BNB": ("bnb", "bnb chain", "binance"),
    "XRP": ("xrp", "ripple"),
    "DOGE": ("dogecoin", "doge"),
    "AVAX": ("avalanche", "avax"),
    "LINK": ("chainlink", "link"),
    "SUI": ("sui", "sui blockchain"),
    "AAVE": ("aave",),
}

_SENTIMENT_SCORE = {
    "negative": -1.0,
    "neutral": 0.0,
    "positive": 1.0,
}


@dataclass(frozen=True, slots=True)
class NarrativeDocument:
    title: str
    url: str
    publisher: str
    observed_at: datetime

    @property
    def source_reference(self) -> str:
        return self.url or f"{self.publisher}:{self.observed_at.isoformat()}"


def _parse_gdelt_time(raw: object) -> datetime | None:
    text = str(raw or "").strip()
    if not text:
        return None
    for candidate in (text, text.replace("Z", "+00:00")):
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


def _publisher(article: Mapping[str, Any], url: str) -> str:
    for field in ("domain", "source", "sourcecountry"):
        value = str(article.get(field) or "").strip()
        if value:
            return value[:200]
    return (urlparse(url).hostname or "unknown")[:200]


def _rss_time(raw: object) -> datetime | None:
    text = str(raw or "").strip()
    if not text:
        return None
    try:
        parsed = parsedate_to_datetime(text)
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return _parse_gdelt_time(text)


def _local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def _matches_symbol(title: str, symbol: str) -> bool:
    lowered = title.lower()
    return any(
        re.search(rf"\b{re.escape(keyword)}\b", lowered)
        for keyword in _SYMBOL_KEYWORDS.get(symbol, ())
    )


def _rss_documents_from_xml(
    xml_text: str,
    *,
    publisher: str,
    symbol: str,
    now: datetime,
) -> tuple[NarrativeDocument, ...]:
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return ()
    floor = now - timedelta(hours=24)
    ceiling = now + timedelta(minutes=5)
    rows: list[NarrativeDocument] = []
    for node in root.iter():
        if _local_name(str(node.tag)) not in {"item", "entry"}:
            continue
        title = ""
        url = ""
        observed_at: datetime | None = None
        for child in list(node):
            name = _local_name(str(child.tag))
            if name == "title" and not title:
                title = " ".join("".join(child.itertext()).split())[:MAX_HEADLINE_CHARS]
            elif name == "link" and not url:
                url = str(child.attrib.get("href") or child.text or "").strip()
            elif name in {"pubdate", "published", "updated", "date"} and observed_at is None:
                observed_at = _rss_time("".join(child.itertext()))
        if (
            not title
            or not _matches_symbol(title, symbol)
            or observed_at is None
            or not floor <= observed_at.astimezone(timezone.utc) <= ceiling
        ):
            continue
        rows.append(
            NarrativeDocument(
                title=title,
                url=url,
                publisher=publisher,
                observed_at=observed_at.astimezone(timezone.utc),
            )
        )
    return tuple(rows)


async def _rss_snapshots(now: datetime) -> tuple[tuple[str, str], ...]:
    async with _RSS_FETCH_LOCK:
        snapshots: dict[str, str] = {}
        missing: list[tuple[str, str]] = []
        for publisher, url in RSS_FEEDS:
            cached = _RSS_CACHE.get(url)
            if cached is not None and (now - cached[0]).total_seconds() <= RSS_CACHE_SECONDS:
                snapshots[publisher] = cached[1]
            else:
                missing.append((publisher, url))

        if missing:
            headers = {"User-Agent": "VETO-Intelligence/0.4"}
            timeout = httpx.Timeout(6.0, connect=3.0)
            async with httpx.AsyncClient(headers=headers, follow_redirects=True, timeout=timeout) as client:
                async def fetch_one(publisher: str, url: str):
                    try:
                        response = await client.get(url)
                        response.raise_for_status()
                        return publisher, url, response.text
                    except (httpx.HTTPError, ValueError, TypeError) as exc:
                        print(
                            f"multimodel-fingpt RSS {publisher} error: "
                            f"{type(exc).__name__}: {exc}"
                        )
                        return publisher, url, None

                fetched = await asyncio.gather(
                    *(fetch_one(publisher, url) for publisher, url in missing)
                )
            for publisher, url, xml_text in fetched:
                if xml_text:
                    _RSS_CACHE[url] = (now, xml_text)
                    snapshots[publisher] = xml_text

        return tuple(
            (publisher, snapshots[publisher])
            for publisher, _ in RSS_FEEDS
            if publisher in snapshots
        )


async def fetch_rss_narrative_documents(
    symbol: str,
    *,
    max_documents: int = MAX_DOCUMENTS,
    now: datetime | None = None,
) -> tuple[NarrativeDocument, ...]:
    symbol = symbol.strip().upper()
    if symbol not in _SYMBOL_KEYWORDS:
        return ()
    observed_now = now or datetime.now(timezone.utc)
    snapshots = await _rss_snapshots(observed_now)

    seen: set[str] = set()
    documents: list[NarrativeDocument] = []
    for publisher, xml_text in snapshots:
        for row in _rss_documents_from_xml(
            xml_text,
            publisher=publisher,
            symbol=symbol,
            now=observed_now,
        ):
            key = (row.url or row.title).lower()
            if key in seen:
                continue
            seen.add(key)
            documents.append(row)
    documents.sort(key=lambda row: row.observed_at, reverse=True)
    selected = tuple(documents[:max_documents])
    if selected:
        print(
            f"multimodel-fingpt {symbol} RSS selected "
            f"{len(selected)} verified headline(s)"
        )
    return selected


async def fetch_gdelt_narrative_documents(
    symbol: str,
    *,
    max_documents: int = MAX_DOCUMENTS,
    now: datetime | None = None,
) -> tuple[NarrativeDocument, ...]:
    """Fetch real, recent, symbol-aware financial headlines without an API key.

    Empty/failing feeds return no documents. They never create synthetic neutral
    narrative evidence.
    """
    symbol = symbol.strip().upper()
    if symbol not in _SYMBOL_QUERY:
        return ()
    if not 1 <= max_documents <= 20:
        raise ValueError("max_documents must be within 1..20")

    observed_now = now or datetime.now(timezone.utc)
    rss_documents = await fetch_rss_narrative_documents(
        symbol,
        max_documents=max_documents,
        now=observed_now,
    )
    if rss_documents:
        return rss_documents

    global _GDELT_COOLDOWN_UNTIL
    if _GDELT_COOLDOWN_UNTIL is not None and observed_now < _GDELT_COOLDOWN_UNTIL:
        return ()

    params = {
        "query": _SYMBOL_QUERY[symbol],
        "mode": "artlist",
        "format": "json",
        "maxrecords": str(max(50, max_documents * 6)),
        "timespan": "24h",
        "sort": "datedesc",
    }
    try:
        async with httpx.AsyncClient(headers={"User-Agent": "VETO-Intelligence/0.2"}) as client:
            response = await client.get(GDELT_DOC_URL, params=params, timeout=10.0)
            response.raise_for_status()
            payload = response.json() or {}
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        _GDELT_COOLDOWN_UNTIL = observed_now + timedelta(seconds=GDELT_FAILURE_COOLDOWN_SECONDS)
        print(
            f"multimodel-fingpt {symbol} GDELT fallback error: "
            f"{type(exc).__name__}; cooldown={GDELT_FAILURE_COOLDOWN_SECONDS}s"
        )
        return ()

    articles = payload.get("articles") if isinstance(payload, Mapping) else None
    if not isinstance(articles, list):
        print(f"multimodel-fingpt {symbol} GDELT fallback payload missing articles")
        return ()

    floor = observed_now - timedelta(hours=24)
    ceiling = observed_now + timedelta(minutes=5)
    seen: set[str] = set()
    documents: list[NarrativeDocument] = []
    for article in articles:
        if not isinstance(article, Mapping):
            continue
        title = " ".join(str(article.get("title") or "").split())[:MAX_HEADLINE_CHARS]
        url = str(article.get("url") or "").strip()
        observed_at = next(
            (
                parsed
                for field in ("seendate", "date", "publishedAt")
                if article.get(field) and (parsed := _parse_gdelt_time(article.get(field))) is not None
            ),
            None,
        )
        if not title or observed_at is None or not floor <= observed_at.astimezone(timezone.utc) <= ceiling:
            continue
        dedupe_key = (url or title).lower()
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        documents.append(
            NarrativeDocument(
                title=title,
                url=url,
                publisher=_publisher(article, url),
                observed_at=observed_at.astimezone(timezone.utc),
            )
        )
    documents.sort(key=lambda row: row.observed_at, reverse=True)
    selected = tuple(documents[:max_documents])
    if not selected:
        print(
            f"multimodel-fingpt {symbol} GDELT returned {len(articles)} article(s) "
            "but none passed title/time/dedup filters"
        )
        return ()
    return selected


def build_fingpt_request_payload(
    symbol: str,
    documents: Sequence[NarrativeDocument],
    *,
    model_id: str,
) -> dict[str, object]:
    if not model_id.strip():
        raise ValueError("FinGPT model_id is required")
    if not documents:
        raise ValueError("FinGPT documents are required")
    return {
        "model_id": model_id,
        "task": "financial_sentiment",
        "asset": symbol.strip().upper(),
        "documents": [
            {
                "text": row.title,
                "source_reference": row.source_reference,
                "observed_at": row.observed_at.isoformat(),
            }
            for row in documents[:MAX_DOCUMENTS]
        ],
    }


def _prediction_confidence(raw: object) -> float:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        raise ValueError("FinGPT prediction confidence must be numeric") from None
    if value > 1.0:
        value /= 100.0
    if not 0.0 <= value <= 1.0:
        raise ValueError("FinGPT prediction confidence must be within 0..1 or 0..100")
    return value


def _evidence_confidence(
    sentiment_counts: Mapping[str, int],
    *,
    document_count: int,
    publisher_count: int,
) -> float:
    """Conservative evidence confidence from batch agreement and source support.

    llama.cpp token logprobs are computed from the raw model logits, while FinGPT
    generation is grammar-constrained to three labels. Those token probabilities
    are therefore not calibrated class probabilities and must not be promoted to
    VETO provider confidence. Confidence here measures reproducible batch support:
    label agreement, document support, and independent-publisher support.
    """
    if document_count <= 0:
        return 0.0
    proportions = [
        count / document_count
        for count in sentiment_counts.values()
        if count > 0
    ]
    if not proportions:
        return 0.0
    entropy = -sum(p * log(p) for p in proportions)
    normalized_entropy = entropy / log(3.0)
    agreement = max(0.0, min(1.0, 1.0 - normalized_entropy))
    document_support = min(1.0, document_count / 6.0)
    publisher_support = min(1.0, max(0, publisher_count) / 3.0)
    support = sqrt(document_support * publisher_support)
    # Until outcome calibration exists, cap narrative evidence at 75 so it can
    # participate as a sensor but cannot dominate Core/Kronos on confidence alone.
    return round(min(75.0, 100.0 * agreement * support), 6)


def fingpt_batch_response_to_evidence(
    raw: Mapping[str, Any],
    *,
    symbol: str,
    documents: Sequence[NarrativeDocument],
    horizon: str = "6h",
) -> ModelEvidence:
    predictions = raw.get("predictions")
    if not isinstance(predictions, list) or not predictions:
        raise ValueError("FinGPT response predictions are required")
    if len(predictions) != len(documents):
        raise ValueError("FinGPT prediction/document count mismatch")

    sentiment_sum = 0.0
    raw_generation_confidences: list[float] = []
    sentiment_counts = {name: 0 for name in _SENTIMENT_SCORE}
    for prediction in predictions:
        if not isinstance(prediction, Mapping):
            raise ValueError("FinGPT prediction must be an object")
        sentiment = str(prediction.get("sentiment") or "").strip().lower()
        if sentiment not in _SENTIMENT_SCORE:
            raise ValueError("FinGPT sentiment must be negative, neutral, or positive")
        raw_generation_confidence = _prediction_confidence(prediction.get("confidence"))
        sentiment_counts[sentiment] += 1
        raw_generation_confidences.append(raw_generation_confidence)
        # Grammar-constrained token logprobs are not calibrated class
        # probabilities. Keep the model label, but aggregate labels equally.
        sentiment_sum += _SENTIMENT_SCORE[sentiment]

    direction_score = sentiment_sum / len(predictions)
    publishers = {row.publisher.lower() for row in documents if row.publisher and row.publisher != "unknown"}
    confidence_pct = _evidence_confidence(
        sentiment_counts,
        document_count=len(documents),
        publisher_count=len(publishers),
    )
    absolute_direction = abs(direction_score)
    magnitude = "high" if absolute_direction >= 0.66 else "medium" if absolute_direction >= 0.30 else "low"
    latest = max(row.observed_at for row in documents)
    digest = hashlib.sha256(
        "|".join(sorted(row.source_reference for row in documents)).encode("utf-8")
    ).hexdigest()[:20]
    model_version = str(raw.get("model_version") or "").strip()
    if not model_version:
        raise ValueError("FinGPT response missing model_version")

    rationale = (
        f"FinGPT sentiment over {len(documents)} verified public-news headlines",
        (
            f"positive={sentiment_counts['positive']} neutral={sentiment_counts['neutral']} "
            f"negative={sentiment_counts['negative']}"
        ),
    )
    return normalize_financial_narrative(
        FinancialNarrativeAssessment(
            provider_model=model_version,
            event_type="financial_news",
            direction_score=direction_score,
            confidence=max(0.0, min(100.0, confidence_pct)),
            magnitude=magnitude,
            horizon=horizon,
            novelty="fresh",
            priced_state="unknown",
            affected_assets=(symbol.strip().upper(),),
            source_reference=f"NEWS:FinGPT:{symbol.strip().upper()}:{latest.isoformat()}:{digest}",
            rationale=rationale,
        ),
        metadata={
            "feed_contract": FINGPT_NEWS_FEED_VERSION,
            "document_count": len(documents),
            "publisher_count": len(publishers),
            "sentiment_counts": sentiment_counts,
            "source_kind": "PUBLIC_NEWS_MULTISOURCE",
            "raw_headlines_persisted": False,
            "confidence_contract": "empirical-label-agreement-v1",
            "raw_generation_confidence_mean": round(
                sum(raw_generation_confidences) / len(raw_generation_confidences), 8
            ),
            "raw_generation_confidence_interpretable_as_class_probability": False,
        },
    )
