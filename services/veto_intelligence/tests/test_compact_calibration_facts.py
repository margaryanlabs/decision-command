from __future__ import annotations

import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

from veto_intelligence.calibration_facts import upsert_calibration_fact
from veto_intelligence.calibration_runner import (
    CALIBRATION_COMPACT_MIN_FACTS,
    recompute_calibration,
)
from veto_intelligence.shadow import _due_signal_frontier, _materialize_due_outcomes


NOW = datetime(2026, 9, 10, 8, 50, tzinfo=timezone.utc)


class RecordingConnection:
    def __init__(self) -> None:
        self.fetch_calls: list[tuple[str, tuple[object, ...], dict[str, object]]] = []
        self.fetchval_calls: list[tuple[str, tuple[object, ...], dict[str, object]]] = []
        self.execute_calls: list[tuple[str, tuple[object, ...], dict[str, object]]] = []
        self.fetchrow_calls: list[tuple[str, tuple[object, ...], dict[str, object]]] = []
        self.closed = False

    async def fetch(self, query: str, *args: object, **kwargs: object):
        self.fetch_calls.append((query, args, kwargs))
        return []

    async def fetchrow(self, query: str, *args: object, **kwargs: object):
        self.fetchrow_calls.append((query, args, kwargs))
        return {"inserted_outcomes": 12, "materialized_facts": 12}

    async def fetchval(self, query: str, *args: object, **kwargs: object):
        self.fetchval_calls.append((query, args, kwargs))
        normalized = " ".join(query.lower().split())
        if "to_regclass('veto.calibration_outcome_facts')" in normalized:
            return "veto.calibration_outcome_facts"
        if "count(*) from veto.calibration_outcome_facts" in normalized:
            return CALIBRATION_COMPACT_MIN_FACTS - 1
        return None

    async def execute(self, query: str, *args: object, **kwargs: object):
        self.execute_calls.append((query, args, kwargs))
        return "INSERT 0 1"

    async def close(self) -> None:
        self.closed = True


class CompactCalibrationFactsTests(unittest.IsolatedAsyncioTestCase):
    async def test_shadow_frontier_is_bounded_before_loading_wide_evidence(self):
        conn = RecordingConnection()
        await _due_signal_frontier(
            conn,
            model_version="tactical-v0.1",
            now=NOW,
            frontier_size=120,
            batch_size=50,
        )

        self.assertEqual(len(conn.fetch_calls), 1)
        query, args, _ = conn.fetch_calls[0]
        sql = " ".join(query.lower().split())
        self.assertIn("with recent as materialized", sql)
        self.assertIn("signal_type='tactical_shadow'", sql)
        self.assertIn("limit $3", sql)
        self.assertIn("limit $4", sql)
        self.assertIn("join veto.signal_observations s on s.id=d.id", sql)
        self.assertEqual(args, ("tactical-v0.1", NOW, 120, 50))

    async def test_shadow_outcomes_are_materialized_setwise_with_compact_facts(self):
        conn = RecordingConnection()
        written, facts = await _materialize_due_outcomes(
            conn,
            model_version="admission-v0.4-cohort-shadow",
            now=NOW,
            frontier_size=120,
            pair_batch_size=240,
        )

        self.assertEqual((written, facts), (12, 12))
        self.assertEqual(len(conn.fetchrow_calls), 1)
        query, args, _ = conn.fetchrow_calls[0]
        sql = " ".join(query.lower().split())
        self.assertIn("with recent as materialized", sql)
        self.assertIn("cross join (values", sql)
        self.assertIn("insert into veto.signal_outcomes", sql)
        self.assertIn("insert into veto.calibration_outcome_facts", sql)
        self.assertIn("limit $3", sql)
        self.assertIn("limit $4", sql)
        self.assertEqual(
            args,
            ("admission-v0.4-cohort-shadow", NOW, 120, 240),
        )

    async def test_fact_writer_extracts_only_narrow_calibration_features(self):
        conn = RecordingConnection()
        evidence = {
            "regime": "FLOW_TREND",
            "features": {
                "order_flow_imbalance": 1.25,
                "microprice_edge_bps": 2.5,
                "depth_imbalance": -0.4,
                "cvd_price_divergence": 0.75,
                "venue_dislocation_bps": 3.0,
                "funding_z": 0.2,
                "oi_shock_z": -0.1,
                "liquidity_vacuum_z": 0.6,
                "quote_churn_z": 0.3,
                "volatility_shock_z": 1.1,
                "large_unpersisted_blob": "must-not-be-stored",
            },
        }

        await upsert_calibration_fact(
            conn,  # type: ignore[arg-type]
            signal_id="00000000-0000-0000-0000-000000000001",
            horizon="5m",
            observed_at=NOW,
            model_version="tactical-v0.1",
            action="SETUP_OBSERVABLE",
            direction="LONG",
            evidence=evidence,
            abs_move_bps=12.0,
            directional_edge_bps=8.0,
            direction_correct=True,
            source_signal_created_at=NOW,
        )

        self.assertEqual(len(conn.execute_calls), 1)
        query, args, _ = conn.execute_calls[0]
        sql = " ".join(query.lower().split())
        self.assertIn("insert into veto.calibration_outcome_facts", sql)
        self.assertNotIn("evidence", sql)
        self.assertEqual(args[5], "long")
        self.assertEqual(args[6], "FLOW_TREND")
        self.assertEqual(args[10:20], (1.25, 2.5, -0.4, 0.75, 3.0, 0.2, -0.1, 0.6, 0.3, 1.1))

    async def test_calibration_preserves_existing_baseline_until_fact_gate(self):
        conn = RecordingConnection()
        with patch(
            "veto_intelligence.calibration_runner.open_connection",
            new=AsyncMock(return_value=conn),
        ):
            result = await recompute_calibration("ignored", model_version="tactical-v0.1")

        self.assertEqual(result["status"], "INSUFFICIENT_COMPACT_FACTS")
        self.assertEqual(result["fact_count"], CALIBRATION_COMPACT_MIN_FACTS - 1)
        self.assertEqual(result["promotion"]["status"], "BASELINE_PRESERVED")
        self.assertEqual(conn.execute_calls, [])
        self.assertTrue(conn.closed)
        all_sql = " ".join(call[0].lower() for call in conn.fetchval_calls)
        self.assertNotIn("signal_observations", all_sql)


class CalibrationRefreshGateTests(unittest.IsolatedAsyncioTestCase):
    async def test_small_delta_preserves_materialized_summary_without_full_scan(self):
        class GateConnection(RecordingConnection):
            async def fetchval(self, query: str, *args: object, **kwargs: object):
                self.fetchval_calls.append((query, args, kwargs))
                normalized = " ".join(query.lower().split())
                if "to_regclass('veto.calibration_outcome_facts')" in normalized:
                    return "veto.calibration_outcome_facts"
                if "to_regclass('veto.calibration_summaries')" in normalized:
                    return "veto.calibration_summaries"
                if "max(computed_at) from veto.calibration_summaries" in normalized:
                    return datetime.now(timezone.utc)
                if "select count(*) from ( select 1 from veto.calibration_outcome_facts" in normalized:
                    return 7
                if "count(*) from veto.calibration_outcome_facts where model_version=$1" in normalized:
                    raise AssertionError("full fact count must not run for a small pending delta")
                return None

        conn = GateConnection()
        with patch(
            "veto_intelligence.calibration_runner.open_connection",
            new=AsyncMock(return_value=conn),
        ):
            result = await recompute_calibration("ignored", model_version="tactical-v0.1")

        self.assertEqual(result["status"], "INCREMENTAL_BATCH_PENDING")
        self.assertEqual(result["new_fact_count"], 7)
        self.assertEqual(conn.fetch_calls, [])
        self.assertEqual(conn.execute_calls, [])
        self.assertTrue(conn.closed)
        all_sql = " ".join(call[0].lower() for call in conn.fetchval_calls)
        self.assertIn("limit $3", all_sql)


if __name__ == "__main__":
    unittest.main()
