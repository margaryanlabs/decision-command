from datetime import datetime, timezone

import pytest

from veto_intelligence.financial_narrative_feed import (
    NarrativeDocument,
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
    assert evidence.metadata["source_kind"] == "GDELT_DOC_2_0"
    assert evidence.metadata["raw_headlines_persisted"] is False
    assert evidence.metadata["grants_decision_authority"] is False
    assert evidence.metadata["grants_execution_authority"] is False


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
