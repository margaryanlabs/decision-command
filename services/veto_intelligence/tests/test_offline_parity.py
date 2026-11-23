"""Independent cross-engine parity contract, synthetic fixture only."""
from __future__ import annotations
import copy
import hashlib
import unittest
import test_offline_walk_forward as wf
from veto_intelligence.offline_parity import compare


def as_js_report(py):
    folds = []
    for f in py['folds']:
        folds.append({'fold': f['fold'], 'test_first_asof_utc': f['test_first_asof_utc'],
                      'test_last_target_utc': f['test_last_target_closed_utc'],
                      'test_rows': f['test_rows'], 'events': f['test_events'],
                      'brier': f['brier'], 'four_minus_range': f['four_minus_range_brier'],
                      'bySym': f['per_symbol']})
    return {'protocol': 'veto-zero-frozen-archive-js-independent-method-crosscheck-20261101',
            'source_signed_by_exchange': False, 'source_read_from_github': True,
            'validated_alpha': False, 'trade_execution_enabled': False,
            'folds': folds, 'pooled': {'test_rows': py['pooled_test']['four']['n'],
            'events': py['pooled_test']['four']['events'],
            'brier': {k: py['pooled_test'][k]['brier'] for k in ('four','range','constant')},
            'four_minus_range': py['four_minus_range_pooled_brier'],
            'four_better_folds': py['four_better_than_range_folds']}}


class TestOfflineParity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        wf.TestOfflineWalkForward.setUpClass()
        cls.py = wf.TestOfflineWalkForward.report
        cls.js = as_js_report(cls.py)

    @classmethod
    def tearDownClass(cls):
        wf.TestOfflineWalkForward.tearDownClass()

    def test_compatible_engines_match_no_trading_admission(self):
        result = compare(self.py, self.js)
        self.assertEqual(result['parity'], 'PASS_WITHIN_1E-7')
        self.assertEqual(result['trading_admission'], 'DENIED')
        self.assertFalse(result['validated_alpha'])

    def test_pinned_file_binding_rejects_changed_source_hashes(self):
        root = wf.TestOfflineWalkForward.root
        js = copy.deepcopy(self.js)
        js['source_git_blobs'] = {}
        for sym in ('BTC', 'ETH', 'SOL'):
            data = (root / (sym + 'USDT.json')).read_bytes()
            js['source_git_blobs'][sym] = hashlib.sha1(
                b'blob ' + str(len(data)).encode('ascii') + b'\x00' + data
            ).hexdigest()
        correct = compare(self.py, js, archive_dir=root)
        self.assertEqual(correct['source_binding'], 'BOTH_ENGINES_MATCH_ARCHIVED_BYTES')
        tampered_python = copy.deepcopy(self.py)
        tampered_python['input_sha256']['BTC'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'CROSS_ENGINE_SOURCE_BYTES_MISMATCH_BTC'):
            compare(tampered_python, js, archive_dir=root)
        js['source_git_blobs']['ETH'] = '0' * 40
        with self.assertRaisesRegex(ValueError, 'CROSS_ENGINE_SOURCE_BYTES_MISMATCH_ETH'):
            compare(self.py, js, archive_dir=root)

    def test_source_binding_refuses_missing_js_provenance(self):
        with self.assertRaisesRegex(ValueError, 'SOURCE_PROVENANCE_MISSING'):
            compare(self.py, self.js, archive_dir=wf.TestOfflineWalkForward.root)

    def test_reject_modified_pooled_brier(self):
        altered = copy.deepcopy(self.js)
        altered['pooled']['brier']['four'] += .002
        with self.assertRaisesRegex(ValueError, 'POOLED_BRIER_four'):
            compare(self.py, altered)

    def test_reject_altered_fold_event_and_asset_event(self):
        altered = copy.deepcopy(self.js)
        altered['folds'][0]['events'] += 1
        with self.assertRaisesRegex(ValueError, 'FOLD_EVENTS'):
            compare(self.py, altered)
        altered = copy.deepcopy(self.js)
        altered['folds'][0]['bySym']['SOL']['events'] += 1
        with self.assertRaisesRegex(ValueError, 'ASSET_EVENTS'):
            compare(self.py, altered)

    def test_reject_shifted_clock_and_wrong_asset_scores(self):
        altered = copy.deepcopy(self.js)
        altered['folds'][0]['test_first_asof_utc'] = '2026-10-01T00:00:00Z'
        with self.assertRaisesRegex(ValueError, 'FOLD_TIMESTAMP'):
            compare(self.py, altered)
        altered = copy.deepcopy(self.js)
        altered['folds'][0]['bySym']['BTC']['four'] += .003
        with self.assertRaisesRegex(ValueError, 'ASSET_BRIER'):
            compare(self.py, altered)

    def test_alleged_production_permission_rejected(self):
        altered = copy.deepcopy(self.js)
        altered['validated_alpha'] = True
        with self.assertRaisesRegex(ValueError, 'FORBIDDEN_RESEARCH_AUTHORITY'):
            compare(self.py, altered)


if __name__ == '__main__':
    unittest.main()
