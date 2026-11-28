"""Private Model Lab API: real auth boundary and read-only Genesis access."""
from contextlib import contextmanager
import os
from pathlib import Path
import sys
from unittest.mock import patch
import unittest
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
from veto_research import api


class PrivateModelLabApi(unittest.TestCase):
    def test_requires_machine_token_and_actor_then_reads_only(self):
        token = "model-lab-fixture-" + "z" * 50
        actor = uuid4()
        observed = []

        class FakeConn:
            def execute(self, query, params):
                if any(word in query.lower() for word in ("insert into", "update genesis", "delete from")):
                    raise AssertionError("model lab cannot mutate")
                observed.append((query, params))
                return self
            def fetchall(self):
                return []

        @contextmanager
        def session(requested_actor=None):
            self.assertEqual(requested_actor, actor)
            yield FakeConn()

        with patch.dict(os.environ, {"VETO_RESEARCH_GATEWAY_TOKEN": token}),                 patch.object(api.db, "session", session), TestClient(api.app) as client:
            self.assertEqual(client.get("/v1/model-lab").status_code, 404)
            self.assertEqual(client.get("/v1/model-lab", headers={
                "Authorization": "Bearer " + token}).status_code, 404)
            response = client.get("/v1/model-lab", headers={
                "Authorization": "Bearer " + token, "X-Veto-Actor": str(actor)})
            self.assertEqual(response.status_code, 200)
            view = response.json()
            self.assertEqual(view["status"], "NO_REGISTERED_MODELS")
            self.assertFalse(view["grants_execution_authority"])
            self.assertEqual(view["models"], [])
            self.assertEqual(len(observed), 1)
            self.assertIn("genesis.models", observed[0][0])


if __name__ == "__main__":
    unittest.main()
