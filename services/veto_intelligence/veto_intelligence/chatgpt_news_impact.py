from __future__ import annotations

from typing import Any


NEWS_IMPACT_VERSION = "chatgpt-news-impact-v1"


def _bounded(value: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, float(value)))


def assess_news_market_impact(
    *,
    headline: str,
    source: str,
    affected_assets: list[str],
    novelty: float,
    credibility: float,
    surprise: float,
    directness: float,
    priced_in: float,
    persistence: float,
    first_order_direction: str = "UNCERTAIN",
    second_order_channels: list[str] | None = None,
) -> dict[str, Any]:
    """Score an explicitly supplied news/event description without pretending to fetch news.

    All scalar inputs are caller-provided assessments on [0,1]. This function does
    not verify the headline or source. The score is an impact-priority heuristic,
    not a return forecast or probability of profit.
    """
    headline = headline.strip()
    source = source.strip()
    if not headline or len(headline) > 800:
        raise ValueError("headline is required and must be <= 800 characters")
    if not source or len(source) > 200:
        raise ValueError("source is required and must be <= 200 characters")
    assets = sorted({item.strip().upper() for item in affected_assets if item.strip()})
    if not assets:
        raise ValueError("at least one affected asset is required")
    if len(assets) > 30:
        raise ValueError("too many affected assets")

    n = _bounded(novelty)
    c = _bounded(credibility)
    s = _bounded(surprise)
    d = _bounded(directness)
    p = _bounded(priced_in)
    persist = _bounded(persistence)

    raw = 100.0 * (
        0.22 * n
        + 0.24 * c
        + 0.22 * s
        + 0.18 * d
        + 0.14 * persist
    )
    tradable = raw * (1.0 - 0.75 * p)
    uncertainty = 100.0 * (1.0 - c) * (0.45 + 0.55 * s)

    if tradable >= 70:
        tier = "HIGH_IMPACT"
    elif tradable >= 45:
        tier = "MATERIAL"
    elif tradable >= 20:
        tier = "WATCH"
    else:
        tier = "LOW_TRADABLE_VALUE"

    direction = first_order_direction.strip().upper()
    if direction not in {"POSITIVE", "NEGATIVE", "MIXED", "UNCERTAIN"}:
        raise ValueError("first_order_direction must be POSITIVE, NEGATIVE, MIXED, or UNCERTAIN")

    return {
        "status": "EXPLICIT_INPUT_NEWS_IMPACT",
        "headline": headline,
        "source": source,
        "affected_assets": assets,
        "impact_tier": tier,
        "impact_priority_score": round(tradable, 2),
        "raw_information_score": round(raw, 2),
        "uncertainty_score": round(uncertainty, 2),
        "first_order_direction": direction,
        "second_order_channels": list(second_order_channels or [])[:20],
        "components": {
            "novelty": n,
            "credibility": c,
            "surprise": s,
            "directness": d,
            "priced_in": p,
            "persistence": persist,
        },
        "version": NEWS_IMPACT_VERSION,
        "boundary": (
            "This tool scores only the event metadata explicitly supplied by the caller. It does not verify that the headline is true, current, unique, or actually priced by the market. impact_priority_score is a triage heuristic, not a forecast, price target, or probability of profit."
        ),
    }
