"""Regression: optional provider refresh must not roll back canonical evidence."""
import asyncio
from datetime import datetime, timezone
from unittest.mock import patch

from veto_intelligence import multimodel_runtime as runtime


class Conn:
    def __init__(self, *, fail_refresh=False):
        self.fail_refresh = fail_refresh
        self.executed = []
        self.committed = False

    async def fetchval(self, query):
        return True

    async def execute(self, query, *args):
        self.executed.append(query)
        if self.fail_refresh:
            raise TimeoutError("projection too slow")

    def transaction(self):
        conn = self
        class Transaction:
            async def __aenter__(self):
                return conn
            async def __aexit__(self, typ, exc, tb):
                conn.committed = typ is None
        return Transaction()


class Pool:
    def __init__(self):
        self.canonical = Conn()
        self.projection = Conn(fail_refresh=True)
        self.calls = 0

    def acquire(self):
        self.calls += 1
        conn = self.canonical if self.calls == 1 else self.projection
        class Acquire:
            async def __aenter__(self):
                return conn
            async def __aexit__(self, *args):
                return False
        return Acquire()


def test_optional_projection_failure_does_not_rollback_evidence():
    async def noop(*args, **kwargs):
        return None

    async def recent(*args, **kwargs):
        return (), ()

    row = runtime.MultimodelRuntimeInput(
        instrument_id="BTC", observed_at=datetime.now(timezone.utc), evidence=()
    )
    pool = Pool()
    sentinel = object()
    with patch.object(runtime, "persist_multimodel_evidence", noop), \\
         patch.object(runtime, "load_recent_multimodel_evidence", recent), \\
         patch.object(runtime, "persist_disagreement_assessment", noop), \\
         patch.object(runtime, "evaluate_multimodel_pipeline", lambda *a, **kw: type("Result", (), {"disagreement": sentinel, "council": None})()):
        asyncio.run(runtime.evaluate_and_persist_multimodel_runtime(pool, row))
    assert pool.canonical.committed
    assert pool.calls == 2
    assert pool.projection.executed
