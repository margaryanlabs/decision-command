from __future__ import annotations

import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import httpx

from veto_intelligence.decision_object import (
    Direction,
    FactorContribution,
    TradeProposal,
    build_structured_decision,
)
from veto_intelligence.decision_repository import persist_structured_decision
from veto_intelligence.outcome_core import DEFAULT_HORIZONS, EXECUTION_PATH_CALCULATION_VERSION, PricePoint
from veto_intelligence.outcome_worker import (
    ClickHousePricePathProvider,
    horizon_duration,
    process_outcome_job,
)


class _Transaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class RecordingConnection:
    def __init__(self) -> None:
        self.executed: list[tuple[str, tuple[object, ...]]] = []
        self.many: list[tuple[str, list[tuple[object, ...]]]] = []

    def transaction(self):
        return _Transaction()

    async def execute(self, sql: str, *args):
        self.executed.append((sql, args))
        return "INSERT 0 1"

    async def executemany(self, sql: str, args):
        self.many.append((sql, list(args)))

    async def fetchval(self, sql: str, *args):
        return None


class OutcomeWorkerTests(unittest.IsolatedAsyncioTestCase):
    async def test_clickhouse_path_uses_derived_price_history(self) -> None:
        body = "\n".join(
            [
                json.dumps({"event_ts": "2026-08-14 12:00:00.000", "mid_price": 100}),
                json.dumps({"event_ts": "2026-08-14 12:05:00.000", "mid_price": 105}),
            ]
        )

        def handler(request: httpx.Request) -> httpx.Response:
            self.assertIn("feature_snapshots", request.url.params["query"])
            self.assertIn("horizon = '1s'", request.url.params["query"])
            self.assertEqual(request.url.params["param_symbol"], "BTC")
            return httpx.Response(200, text=body)

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        provider = ClickHousePricePathProvider(
            "https://clickhouse.example", "veto", "runtime", "secret", client
        )
        at = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        points, reference = await provider.path(
            "BTC-USDT:perpetual", at, at.replace(minute=5)
        )
        self.assertEqual([point.price for point in points], [100, 105])
        self.assertIn("feature_snapshots:BTC", reference)
        await provider.close()

    async def test_decision_persistence_enqueues_every_default_horizon(self) -> None:
        at = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        proposal = TradeProposal(
            "BTC-USDT:perpetual",
            Direction.LONG,
            100,
            95,
            110,
            1_000,
            10_000,
            "1h",
        )
        decision = build_structured_decision(
            proposal=proposal,
            regime_probabilities={"TREND": 70, "CROWDING": 50},
            factors=[FactorContribution("Structure", 12, "trend", "trend-v1", 90)],
            hard_vetoes=[],
            review_reasons=[],
            risks=[],
            counter_evidence=[],
            conditions=[],
            admission_score=70,
            data_quality_status="GOOD",
            data_quality_score=90,
            model_agreement=80,
            sample_size=100,
            required_sample=100,
            feature_reliability=90,
            portfolio_limit_breached=False,
            event_risk={},
            execution_analysis={},
            portfolio_effect={},
            data_quality={"status": "GOOD"},
            model_version="decision-v1",
            calculation_version="decision-calc-v1",
            evidence=[],
            now=at,
        )
        connection = RecordingConnection()
        await persist_structured_decision(
            connection,  # type: ignore[arg-type]
            decision,
            user_id="00000000-0000-0000-0000-000000000001",
            feature_snapshot_reference="clickhouse:snapshot:1",
        )
        job_calls = [rows for sql, rows in connection.many if "background_jobs" in sql]
        self.assertEqual(len(job_calls), 1)
        self.assertEqual(len(job_calls[0]), len(DEFAULT_HORIZONS))
        self.assertEqual(
            {json.loads(row[1])["horizon"] for row in job_calls[0]},
            set(DEFAULT_HORIZONS),
        )

    async def test_sparse_execution_path_persists_unknown_touches_and_terminal_return(self) -> None:
        at = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        row = {
            "created_at": at, "instrument_id": "BTC-USDT:perpetual", "decision_kind": "EXECUTION_PATH",
            "direction": "LONG", "decision": "ENTER", "entry": 100, "target": 110, "stop": 95,
            "position_size": 1000, "account_size": None, "horizon": "5m", "strategy_tag": None,
            "data_quality": {"status": "GOOD"}, "execution_analysis": {}, "expected_value": {},
            "execution_slippage_bps": None, "human_override": False, "confidence": 70,
        }
        connection = RecordingConnection()
        connection.fetchrow = AsyncMock(return_value=row)
        connection.fetchval = AsyncMock(return_value="outcome-id")
        provider = AsyncMock()
        provider.path.return_value = ([PricePoint(at, 100), PricePoint(at + timedelta(minutes=5), 101)], "path")

        await process_outcome_job(connection, provider, {
            "id": "job-id", "payload": {"decision_id": "decision-id", "horizon": "5m"},
        })

        sql, *values = connection.fetchval.call_args.args
        self.assertIn("target_stop_applicable,path_coverage", sql)
        self.assertEqual(values[4], 100)
        self.assertEqual(values[7:11], [None, None, None, None])
        self.assertEqual(values[14], EXECUTION_PATH_CALCULATION_VERSION)
        self.assertEqual(json.loads(values[23]), {
            "observations": 2, "largest_gap_seconds": 300, "maximum_gap_seconds": 5, "complete": False,
        })
        counterfactual = [args for statement, args in connection.executed if "counterfactual_outcomes" in statement]
        self.assertEqual(counterfactual[0][2], "INDETERMINATE")
        self.assertFalse(any("decision_corrections" in statement for statement, _ in connection.executed))

    def test_unknown_horizon_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            horizon_duration("7d")


if __name__ == "__main__":
    unittest.main()
