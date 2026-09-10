from __future__ import annotations

import inspect
import unittest
from unittest.mock import AsyncMock, patch

from veto_intelligence.validation_runner import (
    VALIDATION_COMPACT_MIN_FACTS,
    recompute_validation,
)


class RecordingConnection:
    def __init__(self) -> None:
        self.fetchval_queries: list[str] = []
        self.execute_calls: list[tuple[str, tuple[object, ...]]] = []
        self.closed = False

    async def fetchval(self, query: str, *args: object, **kwargs: object):
        self.fetchval_queries.append(query)
        normalized = " ".join(query.lower().split())
        if "to_regclass('veto.calibration_outcome_facts')" in normalized:
            return "veto.calibration_outcome_facts"
        if "count(*) from veto.calibration_outcome_facts" in normalized:
            return VALIDATION_COMPACT_MIN_FACTS - 1
        return None

    async def fetch(self, query: str, *args: object, **kwargs: object):
        raise AssertionError(f"validation should fail closed before row fetch: {query}")

    async def execute(self, query: str, *args: object, **kwargs: object):
        self.execute_calls.append((query, args))
        return "INSERT 0 1"

    async def close(self) -> None:
        self.closed = True


class CompactValidationFactsTests(unittest.IsolatedAsyncioTestCase):
    async def test_validation_preserves_baseline_until_compact_fact_gate(self) -> None:
        conn = RecordingConnection()
        with patch(
            "veto_intelligence.validation_runner.open_connection",
            new=AsyncMock(return_value=conn),
        ):
            result = await recompute_validation("ignored", model_version="tactical-v0.3-liquidity")

        self.assertEqual(result["status"], "INSUFFICIENT_COMPACT_FACTS")
        self.assertEqual(result["fact_count"], VALIDATION_COMPACT_MIN_FACTS - 1)
        self.assertTrue(result["baseline_preserved"])
        self.assertEqual(conn.execute_calls, [])
        self.assertTrue(conn.closed)

    def test_live_validation_source_never_reads_wide_signal_or_feature_heaps(self) -> None:
        source = inspect.getsource(recompute_validation)
        self.assertIn("veto.calibration_outcome_facts", source)
        self.assertNotIn("veto.signal_observations", source)
        self.assertNotIn("veto.signal_outcomes", source)
        self.assertNotIn("veto.feature_snapshots", source)
        self.assertIn("PRESERVED_BASELINE", source)


if __name__ == "__main__":
    unittest.main()
