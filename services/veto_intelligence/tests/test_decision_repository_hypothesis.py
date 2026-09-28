from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from veto_intelligence.decision_repository import persist_structured_decision


class _Transaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class _FakeConnection:
    def __init__(
        self,
        *,
        hypothesis_matches: bool = True,
        decision_matches: bool = True,
    ):
        self.hypothesis_matches = hypothesis_matches
        self.decision_matches = decision_matches
        self.calls: list[tuple[str, str, tuple[object, ...]]] = []

    def transaction(self):
        return _Transaction()

    async def execute(self, sql: str, *args):
        self.calls.append(("execute", sql, args))
        return "INSERT 0 1"

    async def fetchval(self, sql: str, *args):
        self.calls.append(("fetchval", sql, args))
        if "from veto.trade_hypotheses" in sql:
            return str(args[0]) if self.hypothesis_matches else None
        if "from veto.decision_records" in sql:
            return str(args[0]) if self.decision_matches else None
        raise AssertionError(f"unexpected fetchval query: {sql}")

    async def executemany(self, sql: str, args):
        rows = tuple(args)
        self.calls.append(("executemany", sql, rows))
        return None


def _decision(*, decision_id: str = "11111111-1111-4111-8111-111111111111"):
    now = datetime(2026, 9, 7, 9, 0, tzinfo=timezone.utc)
    proposal = SimpleNamespace(
        instrument_id="BTC-USDT:perpetual",
        direction=SimpleNamespace(value="LONG"),
        entry=100_000.0,
        stop=98_000.0,
        target=104_000.0,
        position_size=1_000.0,
        account_size=20_000.0,
        horizon="1h",
        strategy_tag="canonical-test",
    )
    confidence = SimpleNamespace(
        overall=72.0,
        data_quality=90.0,
        model_agreement=70.0,
        sample_support=60.0,
        regime_certainty=75.0,
        feature_reliability=80.0,
        label="measured confidence",
    )
    return SimpleNamespace(
        decision_id=decision_id,
        proposal=proposal,
        created_at=now,
        expires_at=now + timedelta(hours=1),
        last_evaluated_at=now,
        regime_probabilities={"TREND": 0.7, "RANGE": 0.3},
        factor_scores=[],
        decision=SimpleNamespace(value="WAIT"),
        confidence=confidence,
        evidence=[],
        counter_evidence=[],
        risks=[],
        reconsideration_conditions=[],
        event_risk={},
        execution_analysis={},
        portfolio_effect={},
        data_quality={"state": "GOOD"},
        model_version="v100-test",
        calculation_version="v100-test",
        expected_value=None,
        schema_version="decision-object-v1",
        market_change_indicator=0.0,
    )


class DecisionRepositoryHypothesisTests(unittest.IsolatedAsyncioTestCase):
    async def test_private_decision_materializes_hypothesis_before_decision_record(self) -> None:
        conn = _FakeConnection()
        decision = _decision()
        user_id = "22222222-2222-4222-8222-222222222222"

        with patch(
            "veto_intelligence.decision_repository.publish_decision_memory_on_connection",
            new=AsyncMock(),
        ):
            await persist_structured_decision(
                conn,
                decision,
                user_id=user_id,
                feature_snapshot_reference="feature:btc:1",
            )

        hypothesis_insert_index = next(
            index
            for index, call in enumerate(conn.calls)
            if "insert into veto.trade_hypotheses" in call[1]
        )
        decision_insert_index = next(
            index
            for index, call in enumerate(conn.calls)
            if "insert into veto.decision_records" in call[1]
        )
        self.assertLess(hypothesis_insert_index, decision_insert_index)

        hypothesis_call = conn.calls[hypothesis_insert_index]
        decision_call = conn.calls[decision_insert_index]
        hypothesis_id = hypothesis_call[2][0]
        self.assertEqual(decision_call[2][2], hypothesis_id)
        self.assertEqual(hypothesis_call[2][1], user_id)
        self.assertEqual(hypothesis_call[2][2], decision.proposal.instrument_id)
        self.assertEqual(hypothesis_call[2][3], decision.proposal.direction.value)

    async def test_generated_hypothesis_id_is_stable_for_retry(self) -> None:
        decision = _decision()
        user_id = "22222222-2222-4222-8222-222222222222"
        generated_ids = []

        for _ in range(2):
            conn = _FakeConnection()
            with patch(
                "veto_intelligence.decision_repository.publish_decision_memory_on_connection",
                new=AsyncMock(),
            ):
                await persist_structured_decision(
                    conn,
                    decision,
                    user_id=user_id,
                    feature_snapshot_reference="feature:btc:1",
                )
            hypothesis_call = next(
                call for call in conn.calls if "insert into veto.trade_hypotheses" in call[1]
            )
            generated_ids.append(hypothesis_call[2][0])

        self.assertEqual(generated_ids[0], generated_ids[1])

    async def test_mismatched_hypothesis_fails_before_decision_insert(self) -> None:
        conn = _FakeConnection(hypothesis_matches=False)
        decision = _decision()

        with self.assertRaisesRegex(ValueError, "canonical V100 proposal"):
            await persist_structured_decision(
                conn,
                decision,
                user_id="22222222-2222-4222-8222-222222222222",
                hypothesis_id="33333333-3333-4333-8333-333333333333",
                feature_snapshot_reference="feature:btc:1",
            )

        self.assertTrue(any("insert into veto.trade_hypotheses" in call[1] for call in conn.calls))
        self.assertFalse(any("insert into veto.decision_records" in call[1] for call in conn.calls))

    async def test_decision_id_conflict_fails_before_child_graph_writes(self) -> None:
        conn = _FakeConnection(decision_matches=False)
        decision = _decision()

        with self.assertRaisesRegex(ValueError, "different canonical V100 graph"):
            await persist_structured_decision(
                conn,
                decision,
                user_id="22222222-2222-4222-8222-222222222222",
                feature_snapshot_reference="feature:btc:1",
            )

        self.assertTrue(any("insert into veto.decision_records" in call[1] for call in conn.calls))
        self.assertFalse(any(call[0] == "executemany" for call in conn.calls))

    async def test_non_private_decision_cannot_bind_private_hypothesis(self) -> None:
        conn = _FakeConnection()
        with self.assertRaisesRegex(ValueError, "Only private decisions"):
            await persist_structured_decision(
                conn,
                _decision(),
                user_id=None,
                hypothesis_id="33333333-3333-4333-8333-333333333333",
                privacy_scope="VETO_DERIVED",
                feature_snapshot_reference="feature:btc:1",
            )
        self.assertEqual(conn.calls, [])


if __name__ == "__main__":
    unittest.main()
