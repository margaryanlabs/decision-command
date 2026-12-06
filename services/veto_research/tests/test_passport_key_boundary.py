import unittest
from veto_research.research_passport import build_manifest, verify_manifest

SCOPE = {"symbol": "SOLUSDT", "interval": "1h", "locale": "ru"}
CUTOFF = 1800000000000


def rows(value):
    return [{"tool": name, "payload": {"state": "UNAVAILABLE", "nested": value}}
            for name in ("market", "challenge", "macro", "memory")]


class PassportKeyBoundaryTests(unittest.TestCase):
    def test_nonstring_mapping_keys_cannot_alias_json_strings(self):
        for key in (1, True, None, 1.5):
            with self.subTest(key=key), self.assertRaises(ValueError):
                build_manifest(rows([{key: "receipt"}]), SCOPE, CUTOFF)

    def test_string_key_manifest_cannot_verify_integer_key_evidence(self):
        manifest = build_manifest(rows({"1": "receipt"}), SCOPE, CUTOFF)
        with self.assertRaises(ValueError):
            verify_manifest(manifest, rows({1: "receipt"}), SCOPE, CUTOFF)

    def test_mixed_key_types_rejected_as_value_error(self):
        with self.assertRaises(ValueError):
            build_manifest(rows({1: 1, "2": 2}), SCOPE, CUTOFF)

    def test_string_keys_and_order_independent_fingerprint_preserved(self):
        a = rows({"a": 1, "b": {"1": "receipt"}})
        b = rows({"b": {"1": "receipt"}, "a": 1})
        self.assertEqual(build_manifest(a, SCOPE, CUTOFF), build_manifest(b, SCOPE, CUTOFF))
