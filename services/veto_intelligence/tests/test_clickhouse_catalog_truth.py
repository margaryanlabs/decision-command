import unittest

from veto_intelligence.data_asset_reconciler import (
    ReconciliationRow,
    clickhouse_catalog_state,
)


def row(feed: str, status: str, physical_rows: int = 1) -> ReconciliationRow:
    return ReconciliationRow(
        component=f"clickhouse:{feed}",
        provider=None,
        venue=None,
        symbol=None,
        feed=feed,
        physical_rows=physical_rows,
        first_event_at=None,
        last_event_at=None,
        status=status,
        detail={},
    )


class ClickHouseCatalogTruthTests(unittest.TestCase):
    def test_catalog_is_live_only_when_all_continuous_feeds_are_fresh(self):
        state, detail = clickhouse_catalog_state([
            row("raw_trades", "LIVE"),
            row("raw_orderbooks", "LIVE"),
            row("feature_snapshots", "LIVE"),
        ])

        self.assertEqual(state, "LIVE")
        self.assertIn("raw_trades=LIVE", detail)

    def test_historical_rows_do_not_mask_stale_continuous_feed(self):
        state, detail = clickhouse_catalog_state([
            row("raw_trades", "STALE", 100),
            row("raw_orderbooks", "LIVE", 100),
            row("feature_snapshots", "LIVE", 100),
        ])

        self.assertEqual(state, "DEGRADED")
        self.assertIn("raw_trades=STALE", detail)

    def test_empty_plane_is_unobserved(self):
        state, _ = clickhouse_catalog_state([
            row("raw_trades", "EMPTY", 0),
            row("raw_orderbooks", "EMPTY", 0),
            row("feature_snapshots", "EMPTY", 0),
        ])

        self.assertEqual(state, "UNOBSERVED")


if __name__ == "__main__":
    unittest.main()
