from __future__ import annotations

import json
import unittest
from datetime import datetime, timezone

import httpx

from veto_intelligence.decision_object import (
    Direction,
    FactorContribution,
    TradeProposal,
    build_structured_decision,
)
from veto_intelligence.decision_repository import persist_structured_decision
from veto_intelligence.outcome_worker import (
    ClickHousePricePathProvider,
    horizon_duration,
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
        self.fetchvals: list[tuple[str, tuple[object, ...]]] = []

    def transaction(self):
        return _Transaction()

    async def execute(self, sql: str, *args):
        self.executed.append((sql, args))
        return "INSERT 0 1"

    async def fetchval(self, sql: str, *args):
        self.fetchvals.append((sql, args))
        if "from veto.trade_hypotheses" in sql:
            return str(args[0])
        if "from veto.decision_records" in sql:
            return str(args[0])
        raise AssertionError(f"unexpected fetchval query: {sql}")

    async def executemany(self, sql: str, args):
        self.many.append((sql, list(args)))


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
        hypothesis_calls = [
            args for sql, args in connection.executed if "insert into veto.trade_hypotheses" in sql
        ]
        decision_calls = [
            args for sql, args in connection.executed if "insert into veto.decision_records" in sql
        ]
        self.assertEqual(len(hypothesis_calls), 1)
        self.assertEqual(len(decision_calls), 1)
        self.assertEqual(decision_calls[0][2], hypothesis_calls[0][0])

        job_calls = [rows for sql, rows in connection.many if "background_jobs" in sql]
        self.assertEqual(len(job_calls), 1)
        self.assertEqual(len(job_calls[0]), 5)
        self.assertEqual(
            {json.loads(row[1])["horizon"] for row in job_calls[0]},
            {"5m", "15m", "1h", "4h", "24h"},
        )

    def test_unknown_horizon_is_rejected(self) -> None:
        with self.assertRaises(ValueError):
            horizon_duration("7d")


if __name__ == "__main__":
    unittest.main()
