"""Selected actual readback helper; mocked lifecycle projections and local object store."""
import ast
import hashlib
import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import Mock, patch

SOURCE = Path(__file__).resolve().parents[1] / "veto_research" / "live_sequence_acceptance.py"


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


class Store:
    def __init__(self): self.rows = {}
    def put(self, raw):
        key = digest(raw)
        self.rows[key] = raw
        return key
    def get(self, key, *, max_bytes):
        raw = self.rows[key]
        if len(raw) > max_bytes: raise ValueError("too large")
        return raw


class CaptureIntegrityTests(unittest.TestCase):
    def setUp(self):
        self.store = Store()
        self.memory = {"active": [{"id":"a"}], "counts_now": {"NO_DIRECTION":0}}
        self.evolution = {"status":"COMPARED", "close_change_pct":1.0}
        self.advance = Mock(return_value=self.memory)
        self.compare = Mock(return_value=self.evolution)
        module = ModuleType("_capture_fixture.financial_memory")
        module.advance = self.advance
        pkg = ModuleType("_capture_fixture"); pkg.__path__ = []
        registry = patch.dict(sys.modules, {pkg.__name__:pkg, module.__name__:module})
        registry.start(); self.addCleanup(registry.stop)
        nodes = [n for n in ast.parse(SOURCE.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=="verify_current_capture"]
        self.assertEqual(len(nodes),1)
        env = dict(globals(), __package__=pkg.__name__, mb=SimpleNamespace(compare=self.compare))
        exec(compile(ast.Module(body=nodes,type_ignores=[]),str(SOURCE),"exec"),env)
        self.verify = env["verify_current_capture"]
        self.rebuilt = {"facts":{"close":101}}
        self.old = {"evidence":{"id":"a"*64},"financial_memory":{"active":[]}}
        self.prior = {"artifact_id":self.store.put(canonical(self.old)),"evidence_id":"a"*64,"completed_ms":1800000000100}
        self.brief = self.save({"facts":{"close":101},"financial_memory":self.memory,"evolution":self.evolution})

    def save(self, payload):
        payload = {k:v for k,v in payload.items() if k!="artifact_id"}
        return {**payload,"artifact_id":self.store.put(canonical(payload))}

    def test_first_capture_replays_both(self):
        self.assertEqual(self.verify(self.store,self.brief,self.rebuilt),self.memory)
        self.advance.assert_called_once_with(self.rebuilt,None,previous_available_ms=None)
        self.compare.assert_called_once_with(self.rebuilt,None,previous_available_ms=None)

    def test_second_capture_uses_verified_prior(self):
        self.assertEqual(self.verify(self.store,self.brief,self.rebuilt,self.prior),self.memory)
        self.advance.assert_called_once_with(self.rebuilt,self.old,previous_available_ms=self.prior["completed_ms"])
        self.compare.assert_called_once_with(self.rebuilt,self.old,previous_available_ms=self.prior["completed_ms"])

    def test_corrupt_current_storage(self):
        self.store.rows[self.brief["artifact_id"]] = b"{}"
        with self.assertRaisesRegex(ValueError,"current artifact content mismatch"):
            self.verify(self.store,self.brief,self.rebuilt,self.prior)
        self.advance.assert_not_called()

    def test_valid_hash_but_different_returned_content(self):
        wrong = {**self.brief,"artifact_id":self.store.put(canonical({"other":True}))}
        with self.assertRaisesRegex(ValueError,"current artifact content mismatch"):
            self.verify(self.store,wrong,self.rebuilt,self.prior)

    def test_rehashed_lifecycle_tamper(self):
        for field in ("financial_memory","evolution"):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError,"memory or evolution mismatch"):
                self.verify(self.store,self.save({**self.brief,field:{}}),self.rebuilt,self.prior)

    def test_prior_integrity_and_identity(self):
        with self.assertRaisesRegex(ValueError,"prior artifact identity mismatch"):
            self.verify(self.store,self.brief,self.rebuilt,{**self.prior,"evidence_id":"b"*64})
        self.store.rows[self.prior["artifact_id"]] = b"{}"
        with self.assertRaisesRegex(ValueError,"prior artifact checksum mismatch"):
            self.verify(self.store,self.brief,self.rebuilt,self.prior)


if __name__ == "__main__": unittest.main()
