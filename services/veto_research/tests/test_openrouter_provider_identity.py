"""Transport identity checks with mocked HTTP and accounting seams."""
import importlib.util
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import Mock, patch
import re


def load_transport():
    path = Path(__file__).resolve().parent.parent / 'veto_research' / 'openrouter_execution.py'
    pkg = ModuleType('uhi_provider_fixture')
    pkg.__path__ = []
    catalog = ModuleType(pkg.__name__ + '.openrouter_catalog')
    catalog.BASE_URL = 'https://fixture.invalid'
    catalog.MODEL_ID = re.compile(r'.+')
    economy = ModuleType(pkg.__name__ + '.commercial_economy')
    economy.allocated_external_cost = lambda value, **kw: value
    economy.credits_for_cost = lambda value: (value + 999) // 1000
    policy = ModuleType(pkg.__name__ + '.unified_intelligence_policy')
    policy.Mode = type('Mode', (), {})
    policy.DataScope = type('DataScope', (), {})
    name = pkg.__name__ + '.openrouter_execution'
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {p.__name__: p for p in (pkg, catalog, economy, policy, module)}):
        spec.loader.exec_module(module)
    return module


class Response:
    status_code = 200
    def __init__(self, raw): self.raw = raw
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def iter_bytes(self): yield self.raw


class ProviderIdentityTests(unittest.TestCase):
    def setUp(self):
        self.m = load_transport()
        self.d = SimpleNamespace(expires_ms=2000, export_sha256='approved', cap_microusd=2000, reserved_credits=2)
        self.client = Mock()
        self.claim = Mock(return_value=True)
        self.record = Mock(return_value='settled_new')
        self.uncertain = Mock()
        self.m.body_for = Mock(return_value={})
        self.m.digest = Mock(return_value='approved')
        self.m.receipt_for = Mock(return_value=SimpleNamespace(allocated_microusd=1000, charged_credits=1))
        self.raw = b'{"id":"gen-test","provider":"Vendor","choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"hello"}}]}'

    def run_transport(self, expected='Vendor'):
        self.client.stream.return_value = Response(self.raw)
        return self.m.execute(env={'VETO_OPENROUTER_EXECUTION_ENABLED':'true','OPENROUTER_API_KEY':'fixture'},
            client=self.client, dispatch=self.d, text='hello', now_ms=1000, claim=self.claim,
            record=self.record, uncertain=self.uncertain, expected_provider_name=expected)

    def test_missing_attestation_denies_before_claim(self):
        for name in (None, '', '   ', 'x'*181):
            self.assertEqual(self.run_transport(name).state, 'EXPORT_NOT_APPROVED')
        self.claim.assert_not_called()
        self.client.stream.assert_not_called()

    def test_mismatched_provider_retains_hold(self):
        result = self.run_transport('Other')
        self.assertEqual((result.state, result.generation_id), ('RECONCILIATION_REQUIRED','gen-test'))
        self.uncertain.assert_called_once_with(self.d,'gen-test')
        self.m.receipt_for.assert_not_called()
        self.record.assert_not_called()

    def test_absent_provider_retains_hold(self):
        self.raw = self.raw.replace(b',"provider":"Vendor"', b'')
        self.assertEqual(self.run_transport().state,'RECONCILIATION_REQUIRED')
        self.uncertain.assert_called_once_with(self.d,'gen-test')
        self.record.assert_not_called()

    def test_verified_provider_allows_settlement(self):
        self.assertEqual(self.run_transport().answer,'hello')
        self.record.assert_called_once()
        self.uncertain.assert_not_called()

if __name__ == '__main__': unittest.main()
