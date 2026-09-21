from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping, Sequence
from urllib.parse import urlparse

import httpx

from .multimodel_evidence import ModelEvidence
from .narrative_provider import FinancialNarrativeAssessment, normalize_financial_narrative

GDELT_DOC_URL = "https://api.gdeltproject.org/api/v2/doc/doc"
FINGPT_NEWS_FEED_VERSION = "fingpt-gdelt-feed-v2-24h"
MAX_DOCUMENTS = 8
MAX_HEADLINE_CHARS = 600

_SYMBOL_QUERY = {
    "BTC": '(bitcoin OR "BTC crypto")',
    "ETH": '(ethereum OR ether OR "ETH crypto")',
    "SOL": '(solana OR "SOL crypto")',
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
        print(f"multimodel-fingpt {symbol} GDELT fetch error: {type(exc).__name__}: {exc}")
        return ()

    articles = payload.get("articles") if isinstance(payload, Mapping) else None
    if not isinstance(articles, list):
        print(f"multimodel-fingpt {symbol} GDELT payload missing articles")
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

    weighted_sum = 0.0
    weight_total = 0.0
    confidences: list[float] = []
    sentiment_counts = {name: 0 for name in _SENTIMENT_SCORE}
    for prediction in predictions:
        if not isinstance(prediction, Mapping):
            raise ValueError("FinGPT prediction must be an object")
        sentiment = str(prediction.get("sentiment") or "").strip().lower()
        if sentiment not in _SENTIMENT_SCORE:
            raise ValueError("FinGPT sentiment must be negative, neutral, or positive")
        confidence = _prediction_confidence(prediction.get("confidence"))
        sentiment_counts[sentiment] += 1
        confidences.append(confidence)
        weighted_sum += _SENTIMENT_SCORE[sentiment] * max(confidence, 0.05)
        weight_total += max(confidence, 0.05)

    direction_score = weighted_sum / weight_total if weight_total else 0.0
    publishers = {row.publisher.lower() for row in documents if row.publisher and row.publisher != "unknown"}
    diversity_factor = min(1.0, 0.70 + 0.06 * len(publishers))
    confidence_pct = 100.0 * (sum(confidences) / len(confidences)) * diversity_factor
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
        f"FinGPT sentiment over {len(documents)} real GDELT headlines",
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
            source_reference=f"GDELT:FinGPT:{symbol.strip().upper()}:{latest.isoformat()}:{digest}",
            rationale=rationale,
        ),
        metadata={
            "feed_contract": FINGPT_NEWS_FEED_VERSION,
            "document_count": len(documents),
            "publisher_count": len(publishers),
            "sentiment_counts": sentiment_counts,
            "source_kind": "GDELT_DOC_2_0",
            "raw_headlines_persisted": False,
        },
    )
