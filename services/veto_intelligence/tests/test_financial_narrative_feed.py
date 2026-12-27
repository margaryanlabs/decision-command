from datetime import datetime, timezone

import pytest

from veto_intelligence.financial_narrative_feed import (
    NarrativeDocument,
    _rss_documents_from_xml,
    _evidence_confidence,
    build_fingpt_request_payload,
    fingpt_batch_response_to_evidence,
)


def _documents():
    observed_at = datetime(2026, 9, 6, 18, 0, tzinfo=timezone.utc)
    return (
        NarrativeDocument(
            title="Bitcoin ETF inflows accelerate",
            url="https://example.com/a",
            publisher="example.com",
            observed_at=observed_at,
        ),
        NarrativeDocument(
            title="Bitcoin liquidity remains mixed",
            url="https://example.net/b",
            publisher="example.net",
            observed_at=observed_at,
        ),
    )


def test_build_fingpt_payload_preserves_real_source_references():
    documents = _documents()
    payload = build_fingpt_request_payload(
        "btc",
        documents,
        model_id="FinGPT/fingpt-mt_llama2-7b_lora",
    )
    assert payload["asset"] == "BTC"
    assert payload["task"] == "financial_sentiment"
    assert payload["documents"][0]["source_reference"] == documents[0].url


def test_fingpt_batch_response_becomes_evidence_without_decision_authority():
    evidence = fingpt_batch_response_to_evidence(
        {
            "model_version": "FinGPT/fingpt-mt_llama2-7b_lora",
            "predictions": [
                {"sentiment": "positive", "confidence": 0.8},
                {"sentiment": "neutral", "confidence": 0.6},
            ],
        },
        symbol="BTC",
        documents=_documents(),
    )
    assert evidence.provider == "FINGPT"
    assert evidence.signal_name == "financial_narrative"
    assert 0 < evidence.direction_score <= 1
    assert evidence.metadata["source_kind"] == "PUBLIC_NEWS_MULTISOURCE"
    assert evidence.metadata["raw_headlines_persisted"] is False
    assert evidence.metadata["grants_decision_authority"] is False
    assert evidence.metadata["grants_execution_authority"] is False


def test_fingpt_evidence_confidence_uses_batch_agreement_not_raw_token_probability():
    counts = {"negative": 0, "neutral": 0, "positive": 6}
    confidence = _evidence_confidence(
        counts,
        document_count=6,
        publisher_count=3,
    )
    assert confidence == 75.0

    split = _evidence_confidence(
        {"negative": 3, "neutral": 0, "positive": 3},
        document_count=6,
        publisher_count=3,
    )
    # Two equal classes out of three have agreement 1 - log(2)/log(3).
    assert split == 36.907025
    assert _evidence_confidence(
        {"negative": 2, "neutral": 2, "positive": 2},
        document_count=6, publisher_count=3,
    ) == 0.0


def test_fingpt_batch_confidence_is_not_collapsed_by_unconditional_token_logprobs():
    documents = (
        NarrativeDocument(
            title=f"Bitcoin market headline {index}",
            url=f"https://publisher{index % 3}.example/{index}",
            publisher=f"publisher{index % 3}.example",
            observed_at=datetime(2026, 9, 6, 18, 0, tzinfo=timezone.utc),
        )
        for index in range(6)
    )
    evidence = fingpt_batch_response_to_evidence(
        {
            "model_version": "FinGPT/fingpt-mt_llama2-7b_lora",
            "predictions": [
                {"sentiment": "positive", "confidence": 0.000004}
                for _ in range(6)
            ],
        },
        symbol="BTC",
        documents=tuple(documents),
    )
    assert evidence.confidence == 75.0
    assert evidence.metadata["confidence_contract"] == "empirical-label-agreement-v1"
    assert evidence.metadata["raw_generation_confidence_interpretable_as_class_probability"] is False
    assert evidence.metadata["raw_generation_confidence_mean"] < 0.001


def test_fingpt_response_rejects_partial_prediction_batches():
    with pytest.raises(ValueError, match="count mismatch"):
        fingpt_batch_response_to_evidence(
            {
                "model_version": "FinGPT/fingpt-mt_llama2-7b_lora",
                "predictions": [{"sentiment": "positive", "confidence": 0.8}],
            },
            symbol="BTC",
            documents=_documents(),
        )


def test_fingpt_response_rejects_unknown_sentiment():
    with pytest.raises(ValueError, match="sentiment"):
        fingpt_batch_response_to_evidence(
            {
                "model_version": "FinGPT/fingpt-mt_llama2-7b_lora",
                "predictions": [
                    {"sentiment": "bullish", "confidence": 0.8},
                    {"sentiment": "neutral", "confidence": 0.7},
                ],
            },
            symbol="BTC",
            documents=_documents(),
        )


def test_production_narrative_feed_uses_bounded_24h_window():
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "financial_narrative_feed.py"
    ).read_text(encoding="utf-8")
    loader = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "multimodel_input_loader.py"
    ).read_text(encoding="utf-8")
    assert '"timespan": "24h"' in source
    assert "timedelta(hours=24)" in source
    assert 'horizon="24h"' in loader
    assert "skipped: no verified narrative documents" in loader


def test_rss_fallback_filters_by_symbol_and_time_window():
    xml = """<?xml version="1.0"?>
    <rss><channel>
      <item>
        <title>Bitcoin liquidity improves as spot demand returns</title>
        <link>https://example.org/btc</link>
        <pubDate>Mon, 21 Sep 2026 22:30:00 +0000</pubDate>
      </item>
      <item>
        <title>Ethereum validators prepare for an upgrade</title>
        <link>https://example.org/eth</link>
        <pubDate>Mon, 21 Sep 2026 22:35:00 +0000</pubDate>
      </item>
    </channel></rss>"""
    rows = _rss_documents_from_xml(
        xml,
        publisher="Example",
        symbol="BTC",
        now=datetime(2026, 9, 21, 23, 0, tzinfo=timezone.utc),
    )
    assert len(rows) == 1
    assert rows[0].title.startswith("Bitcoin")
    assert rows[0].publisher == "Example"


def test_production_feed_has_independent_rss_fallbacks():
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "financial_narrative_feed.py"
    ).read_text(encoding="utf-8")
    assert "https://cointelegraph.com/rss" in source
    assert "https://www.coindesk.com/arc/outboundfeeds/rss/" in source
    assert "https://decrypt.co/feed" in source
    assert "fetch_rss_narrative_documents" in source
    assert "PUBLIC_NEWS_MULTISOURCE" in source


def test_rss_is_primary_and_gdelt_is_only_fallback():
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "financial_narrative_feed.py"
    ).read_text(encoding="utf-8")
    gdelt_fn = source.split("async def fetch_gdelt_narrative_documents", 1)[1]
    assert "rss_documents = await fetch_rss_narrative_documents" in gdelt_fn
    assert gdelt_fn.index("rss_documents = await fetch_rss_narrative_documents") < gdelt_fn.index("params = {")
    assert "RSS_CACHE_SECONDS = 60" in source
    assert "_RSS_FETCH_LOCK" in source


def test_narrative_feed_covers_the_full_production_crypto_universe():
    from veto_intelligence.financial_narrative_feed import _SYMBOL_KEYWORDS, _SYMBOL_QUERY

    expected = {"BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "SUI", "AAVE"}
    assert expected <= set(_SYMBOL_KEYWORDS)
    assert expected <= set(_SYMBOL_QUERY)


def test_expanded_crypto_titles_match_symbol_specific_terms():
    from datetime import datetime, timezone
    from veto_intelligence.financial_narrative_feed import _rss_documents_from_xml

    now = datetime(2026, 9, 23, 17, 0, tzinfo=timezone.utc)
    cases = {
        "BNB": "BNB Chain activity rises as liquidity improves",
        "XRP": "XRP market reacts to new Ripple development",
        "DOGE": "Dogecoin derivatives activity accelerates",
        "AVAX": "Avalanche ecosystem sees renewed AVAX demand",
        "LINK": "Chainlink adoption supports LINK market activity",
        "SUI": "Sui blockchain liquidity expands across the ecosystem",
        "AAVE": "Aave lending activity changes as DeFi liquidity shifts",
    }
    for symbol, title in cases.items():
        xml = f"""<?xml version="1.0"?>
        <rss><channel><item>
          <title>{title}</title>
          <link>https://example.org/{symbol.lower()}</link>
          <pubDate>Wed, 23 Sep 2026 16:30:00 +0000</pubDate>
        </item></channel></rss>"""
        rows = _rss_documents_from_xml(xml, publisher="Example", symbol=symbol, now=now)
        assert len(rows) == 1, symbol


def test_gdelt_failure_uses_process_cooldown_instead_of_retrying_every_symbol():
    from pathlib import Path

    source = (
        Path(__file__).resolve().parents[1]
        / "veto_intelligence"
        / "financial_narrative_feed.py"
    ).read_text(encoding="utf-8")
    assert "GDELT_FAILURE_COOLDOWN_SECONDS = 15 * 60" in source
    assert "_GDELT_COOLDOWN_UNTIL" in source
    assert "observed_now < _GDELT_COOLDOWN_UNTIL" in source
    assert "_GDELT_COOLDOWN_UNTIL = observed_now + timedelta" in source
