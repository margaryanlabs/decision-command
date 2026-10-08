from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest

from veto_intelligence.market_state_snapshot import (
    HorizonState,
    create_shadow_snapshot,
)
from veto_intelligence.shadow_state_repository import persist_shadow_market_snapshot


NOW = datetime(2026, 10, 8, 12, 0, tzinfo=timezone.utc)
DECISION_ID = "c086c4dc-7f50-4c9c-a672-aaf47e47bd07"
FEATURE_REF = "feature-point-in-time-123"


class FakeTransaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class FakeConnection:
    def __init__(self):
        self.created_at = NOW
        self.feature_ref = FEATURE_REF
        self.decision_present = True
        self.saved = None
        self.insert_count = 0

    def transaction(self):
        return FakeTransaction()

    async def fetchrow(self, statement, *args):
        if "from veto.decision_records" in statement:
            if not self.decision_present:
                return None
            return {
                "created_at": self.created_at,
                "feature_snapshot_reference": self.feature_ref,
            }
        if "from veto.shadow_market_state_snapshots" in statement:
            return self.saved
        raise AssertionError(f"unexpected query: {statement}")

    async def fetchval(self, statement, *args):
        assert "insert into veto.shadow_market_state_snapshots" in statement
        assert args[0] == DECISION_ID
        if self.saved is not None:
            return None
        self.saved = {
            "content_sha256": args[5],
            "feature_snapshot_reference": args[3],
            "source_lineage_references": args[4],
        }
        self.insert_count += 1
        return str(uuid4())


def snapshot(*, as_of=NOW, strength=0.7):
    state = HorizonState(
        horizon="1h",
        regime_label="BULLISH",
        state_strength_index=strength,
        evidence_coverage_index=0.8,
        uncertainty_label="UNKNOWN",
        observed_at=as_of - timedelta(seconds=1),
        available_at=as_of,
        feature_version="observed-v1",
        missing_domains=("onchain",),
    )
    return create_shadow_snapshot(
        decision_id=DECISION_ID, as_of=as_of, states=[state]
    )


def run(conn, record, *, ref=FEATURE_REF, lineage=("canonical:123",)):
    return asyncio.run(
        persist_shadow_market_snapshot(
            conn,
            snapshot=record,
            feature_snapshot_reference=ref,
            source_lineage_references=lineage,
        )
    )


def test_first_write_succeeds_and_replay_is_idempotent():
    conn = FakeConnection()
    original = snapshot()
    assert run(conn, original) is True
    assert run(conn, original) is False
    assert conn.insert_count == 1


def test_conflicting_same_decision_snapshot_is_rejected():
    conn = FakeConnection()
    assert run(conn, snapshot()) is True
    with pytest.raises(ValueError, match="conflicting"):
        run(conn, snapshot(strength=0.8))


def test_late_information_is_rejected():
    conn = FakeConnection()
    with pytest.raises(ValueError, match="post-decision"):
        run(conn, snapshot(as_of=NOW + timedelta(seconds=1)))
    assert conn.saved is None


def test_source_lineage_must_match_existing_decision():
    conn = FakeConnection()
    with pytest.raises(ValueError, match="does not match"):
        run(conn, snapshot(), ref="other-feature-id")
    assert conn.saved is None


def test_undeclared_decision_is_rejected():
    conn = FakeConnection()
    conn.decision_present = False
    with pytest.raises(ValueError, match="not found"):
        run(conn, snapshot())


def test_duplicated_or_unobserved_lineage_is_rejected():
    conn = FakeConnection()
    with pytest.raises(ValueError, match="unique"):
        run(conn, snapshot(), lineage=("duplicate", "duplicate"))
    with pytest.raises(ValueError, match="nonempty"):
        run(conn, snapshot(), lineage=("",))
    assert conn.saved is None


def test_same_hash_with_altered_lineage_is_rejected():
    conn = FakeConnection()
    assert run(conn, snapshot()) is True
    with pytest.raises(ValueError, match="conflicting"):
        run(conn, snapshot(), lineage=("canonical:other",))


def test_invalid_hash_is_rejected_before_any_database_write():
    from dataclasses import replace

    conn = FakeConnection()
    forged = replace(snapshot(), content_sha256="0" * 64)
    with pytest.raises(ValueError, match="hash"):
        run(conn, forged)
    assert conn.saved is None


def test_only_shadow_has_no_runtime_authority():
    import veto_intelligence.shadow_state_repository as archive

    assert archive.RESEARCH_STATUS == "SHADOW"
    assert archive.PRODUCTION_DECISION_AUTHORITY is False
