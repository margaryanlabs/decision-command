from __future__ import annotations

import os
import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

from veto_intelligence.institutional_feeds import (
    FRED_SERIES,
    _GDELT_EVENT_QUERY,
    _articles_to_event_context,
    _PROVIDER_CACHE,
    _cached_provider,
    _calendar_clear_observation,
    _cftc_positioning_from_rows,
    _google_news_rss_articles,
    _headline_event_score,
    _robust_impulse,
    _run_event_provider,
    _scheduled_release_severity,
    fetch_fred_context,
)


class InstitutionalFeedTests(unittest.IsolatedAsyncioTestCase):
    def test_impulse_requires_history_and_is_bounded(self):
        self.assertIsNone(_robust_impulse([1.0, 2.0, 3.0]))
        value = _robust_impulse([1.0, 1.1, 0.9, 1.05, 1.0, 30.0])
        self.assertIsNotNone(value)
        self.assertLessEqual(abs(value or 0.0), 6.0)

    async def test_event_provider_wrapper_fail_closes_on_unexpected_error(self):
        async def broken():
            raise RuntimeError("boom")

        with patch("builtins.print") as printer:
            rows = await _run_event_provider("google-news-rss", broken)
        self.assertEqual(rows, [])
        self.assertTrue(
            any(
                "provider=google-news-rss" in str(call)
                and "RuntimeError" in str(call)
                for call in printer.call_args_list
            )
        )

    async def test_missing_fred_key_is_missing_evidence_not_neutral(self):
        with patch.dict(os.environ, {}, clear=True):
            rows = await fetch_fred_context()
        self.assertEqual(rows, [])

    def test_dollar_series_uses_release_aware_half_life(self):
        _, _, half_life = FRED_SERIES["dollar"]
        self.assertGreaterEqual(half_life, 14 * 24 * 60 * 60)

    def test_headline_classifier_only_detects_explicit_high_impact_events(self):
        scored = _headline_event_score("Major exchange halts withdrawals after exchange hack")
        self.assertIsNotNone(scored)
        assert scored is not None
        self.assertGreaterEqual(scored[0], 0.8)
        self.assertEqual(scored[1], "crypto")

    def test_gdelt_query_matches_explicit_event_taxonomy_not_generic_market_noise(self):
        query = _GDELT_EVENT_QUERY.lower()
        for term in (
            "systemic risk",
            "sovereign default",
            "missile strike",
            "military attack",
            "new sanctions",
            "stablecoin depeg",
            "exchange hack",
            "liquidation cascade",
        ):
            self.assertIn(term, query)
        self.assertNotIn(" markets ", query)
        self.assertNotIn(" dollar ", query)
        self.assertNotIn(" federal reserve ", query)

    def test_ordinary_market_commentary_does_not_create_event_risk(self):
        self.assertIsNone(_headline_event_score("Bitcoin gains 2% as traders watch resistance"))

    def test_systemic_event_has_priority_when_multiple_terms_match(self):
        scored = _headline_event_score("Sovereign default fears trigger emergency sanctions discussion")
        self.assertIsNotNone(scored)
        assert scored is not None
        self.assertEqual(scored[1], "systemic")
        self.assertGreater(scored[0], 0.9)

    def test_cftc_asset_manager_history_produces_positioning_score(self):
        rows = [
            {
                "report_date_as_yyyy_mm_dd": f"2026-07-{7 + i:02d}T00:00:00.000",
                "open_interest_all": "1000",
                "asset_mgr_positions_long": str(320 + i * 18),
                "asset_mgr_positions_short": str(360 - i * 8),
            }
            for i in range(6)
        ]
        result = _cftc_positioning_from_rows(rows)
        self.assertIsNotNone(result)
        assert result is not None
        score, observed_at = result
        self.assertGreater(score, 0.0)
        self.assertLessEqual(abs(score), 6.0)
        self.assertEqual(observed_at.tzinfo, timezone.utc)

    def test_google_news_rss_parser_preserves_original_publishers(self):
        xml = """<?xml version="1.0" encoding="UTF-8"?>
        <rss><channel>
          <item>
            <title>Missile strike raises market risk - Publisher One</title>
            <pubDate>Sun, 27 Sep 2026 12:00:00 GMT</pubDate>
            <source url="https://one.example">Publisher One</source>
          </item>
          <item>
            <title>Markets react after missile strike - Publisher Two</title>
            <pubDate>Sun, 27 Sep 2026 12:05:00 GMT</pubDate>
            <source url="https://two.example">Publisher Two</source>
          </item>
        </channel></rss>"""
        articles = _google_news_rss_articles(xml)
        self.assertEqual(len(articles), 2)
        self.assertEqual(
            {row["source_name"] for row in articles},
            {"Publisher One", "Publisher Two"},
        )
        rows = _articles_to_event_context(
            articles,
            source_prefix="GoogleNewsRSS",
            time_fields=("publishedAt",),
            publisher_fields=("source_name",),
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].category, "geopolitical_event")
        self.assertGreater(rows[0].value, 0.0)

    def test_event_fallback_requires_two_publishers(self):
        articles = [
            {
                "title": "Missile strike raises market risk",
                "seendate": "20260906T090000Z",
                "domain": "publisher-one.example",
            },
            {
                "title": "Markets react after missile strike",
                "seendate": "20260906T091500Z",
                "domain": "publisher-two.example",
            },
        ]
        rows = _articles_to_event_context(
            articles,
            source_prefix="GDELT",
            time_fields=("seendate",),
            publisher_fields=("domain",),
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].category, "geopolitical_event")
        self.assertGreater(rows[0].value, 0.0)
        self.assertIsInstance(rows[0].observed_at, datetime)

    def test_scheduled_release_classifier_tracks_only_high_impact_releases(self):
        self.assertGreaterEqual(
            _scheduled_release_severity("Federal Open Market Committee"),
            0.9,
        )
        self.assertGreaterEqual(
            _scheduled_release_severity("Consumer Price Index"),
            0.9,
        )
        self.assertIsNone(
            _scheduled_release_severity("Weekly petroleum status report")
        )

    async def test_partial_provider_result_is_not_cached(self):
        _PROVIDER_CACHE.clear()
        loader = AsyncMock(return_value=[
            object(),
            object(),
            object(),
        ])
        rows = await _cached_provider(
            "fred-test",
            3600.0,
            loader,
            min_rows_to_cache=4,
        )
        self.assertEqual(len(rows), 3)
        self.assertNotIn("fred-test", _PROVIDER_CACHE)

    async def test_complete_provider_result_is_cached(self):
        _PROVIDER_CACHE.clear()
        payload = [object(), object(), object(), object()]
        loader = AsyncMock(return_value=payload)
        first = await _cached_provider(
            "fred-test",
            3600.0,
            loader,
            min_rows_to_cache=4,
        )
        second = await _cached_provider(
            "fred-test",
            3600.0,
            loader,
            min_rows_to_cache=4,
        )
        self.assertEqual(first, payload)
        self.assertEqual(second, payload)
        self.assertEqual(loader.await_count, 1)

    def test_monitored_clear_requires_successful_calendar_coverage(self):
        now = datetime(2026, 9, 27, 12, 0, tzinfo=timezone.utc)
        self.assertIsNone(
            _calendar_clear_observation(now=now, tracked=8, successful=1)
        )
        clear = _calendar_clear_observation(
            now=now,
            tracked=8,
            successful=8,
        )
        self.assertIsNotNone(clear)
        assert clear is not None
        self.assertEqual(clear.category, "scheduled_event")
        self.assertEqual(clear.value, 0.0)
        self.assertIn("clear-72h", clear.source)
        self.assertGreater(clear.confidence, 0.7)

    def test_event_fallback_rejects_single_publisher(self):
        articles = [
            {
                "title": "Missile strike raises market risk",
                "seendate": "20260906T090000Z",
                "domain": "publisher-one.example",
            }
        ]
        rows = _articles_to_event_context(
            articles,
            source_prefix="GDELT",
            time_fields=("seendate",),
            publisher_fields=("domain",),
        )
        self.assertEqual(rows, [])


if __name__ == "__main__":
    unittest.main()
