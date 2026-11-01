"""Fail-closed exact-source cross-language parity for archived VETO ZERO folds.

Checks a Python replay against the separately archived JS diagnostic. It DOES
NOT establish alpha, independent venue replication or exchange attestation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

PY_PROTOCOL = 'veto-zero-expanding-walkforward-4x96h-v1'
JS_PROTOCOL = 'veto-zero-frozen-archive-js-independent-method-crosscheck-20261101'
TOLERANCE = 1e-7
SYMS = ('BTC', 'ETH', 'SOL')


def _instant(text: str) -> datetime:
    if not isinstance(text, str):
        raise ValueError('INVALID_PARITY_TIMESTAMP')
    try:
        d = datetime.fromisoformat(text.replace('Z', '+00:00'))
    except ValueError as exc:
        raise ValueError('INVALID_PARITY_TIMESTAMP') from exc
    if d.tzinfo is None or d.utcoffset() is None or d.utcoffset().total_seconds() != 0:
        raise ValueError('PARITY_REQUIRES_UTC')
    return d.astimezone(timezone.utc)


def _equal_number(a: object, b: object, name: str) -> None:
    if type(a) not in (int, float) or type(b) not in (int, float):
        raise ValueError('INVALID_PARITY_NUMBER_' + name)
    if not (math.isfinite(a) and math.isfinite(b)) or not math.isclose(a, b, rel_tol=0.0, abs_tol=TOLERANCE):
        raise ValueError('CROSS_ENGINE_DIVERGENCE_' + name)


def compare(python: dict, javascript: dict, *, archive_dir: str | Path | None = None) -> dict:
    if not isinstance(python, dict) or python.get('protocol') != PY_PROTOCOL:
        raise ValueError('INVALID_PYTHON_EVIDENCE_PROTOCOL')
    if not isinstance(javascript, dict) or javascript.get('protocol') != JS_PROTOCOL:
        raise ValueError('INVALID_JS_EVIDENCE_PROTOCOL')
    if (python.get('validated_alpha') is not False or python.get('trading_enabled') is not False or
        javascript.get('validated_alpha') is not False or javascript.get('trade_execution_enabled') is not False):
        raise ValueError('FORBIDDEN_RESEARCH_AUTHORITY')
    # Numerical agreement is not sufficient: bind BOTH engine reports to
    # identical archived source bytes when validating an actual reproduction.
    source_binding = 'UNVERIFIED_NO_SOURCE_FILES'
    if archive_dir is not None:
        archive = Path(archive_dir)
        py_sha = python.get('input_sha256')
        js_blobs = javascript.get('source_git_blobs')
        if not isinstance(py_sha, dict) or set(py_sha) != set(SYMS) or \
           not isinstance(js_blobs, dict) or set(js_blobs) != set(SYMS):
            raise ValueError('SOURCE_PROVENANCE_MISSING')
        js_sha = javascript.get('source_sha256')
        if js_sha is not None and (not isinstance(js_sha, dict) or set(js_sha) != set(SYMS)):
            raise ValueError('SOURCE_PROVENANCE_MISSING')
        for symbol in SYMS:
            data = (archive / (symbol + 'USDT.json')).read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            blob = hashlib.sha1(b'blob ' + str(len(data)).encode('ascii') + b'\x00' + data).hexdigest()
            if py_sha[symbol] != digest or js_blobs[symbol] != blob or \
               (js_sha is not None and js_sha[symbol] != digest):
                raise ValueError('CROSS_ENGINE_SOURCE_BYTES_MISMATCH_' + symbol)
        source_binding = 'BOTH_ENGINES_MATCH_ARCHIVED_BYTES'
    ps, js = python.get('folds'), javascript.get('folds')
    if not isinstance(ps, list) or not isinstance(js, list) or len(ps) != len(js) or len(ps) != 4:
        raise ValueError('FOLD_PARITY_COUNT_MISMATCH')
    for i, (p, j) in enumerate(zip(ps, js), 1):
        if p.get('fold') != i or j.get('fold') != i:
            raise ValueError('FOLD_PARITY_SEQUENCE_MISMATCH')
        for pkey, jkey in (('train_last_closed_utc', None),
                           ('test_first_asof_utc', 'test_first_asof_utc'),
                           ('test_last_target_closed_utc', 'test_last_target_utc')):
            if jkey:
                if _instant(p[pkey]) != _instant(j[jkey]):
                    raise ValueError('CROSS_ENGINE_DIVERGENCE_FOLD_TIMESTAMP')
        if type(p.get('test_rows')) is not int or type(j.get('test_rows')) is not int or p['test_rows'] != j['test_rows']:
            raise ValueError('CROSS_ENGINE_DIVERGENCE_FOLD_SIZE')
        if type(p.get('test_events')) is not int or type(j.get('events')) is not int or p['test_events'] != j['events']:
            raise ValueError('CROSS_ENGINE_DIVERGENCE_FOLD_EVENTS')
        for key in ('constant', 'range', 'four'):
            _equal_number(p['brier'][key], j['brier'][key], 'FOLD_BRIER_' + key)
        _equal_number(p['four_minus_range_brier'], j['four_minus_range'], 'FOLD_BRIER_DELTA')
        per_py, per_js = p['per_symbol'], j['bySym']
        if set(per_py) != set(SYMS) or set(per_js) != set(SYMS):
            raise ValueError('CROSS_ENGINE_ASSET_UNIVERSE_MISMATCH')
        for symbol in SYMS:
            if type(per_py[symbol].get('events')) is not int or per_py[symbol]['events'] != per_js[symbol]['events']:
                raise ValueError('CROSS_ENGINE_DIVERGENCE_ASSET_EVENTS')
            for metric in ('four', 'range'):
                _equal_number(per_py[symbol][metric], per_js[symbol][metric], 'ASSET_BRIER_' + symbol + '_' + metric)
    pooled = python.get('pooled_test')
    js_pooled = javascript.get('pooled')
    if not isinstance(pooled, dict) or not isinstance(js_pooled, dict):
        raise ValueError('POOLED_PARITY_MISSING')
    if any(type(js_pooled.get(k)) is not int for k in ('test_rows', 'events', 'four_better_folds')):
        raise ValueError('POOLED_PARITY_COUNT_INVALID')
    if pooled['four']['n'] != js_pooled['test_rows'] or pooled['four']['events'] != js_pooled['events']:
        raise ValueError('CROSS_ENGINE_DIVERGENCE_POOLED_COUNT')
    if python.get('four_better_than_range_folds') != js_pooled['four_better_folds']:
        raise ValueError('CROSS_ENGINE_DIVERGENCE_WIN_COUNT')
    for key in ('constant', 'range', 'four'):
        _equal_number(pooled[key]['brier'], js_pooled['brier'][key], 'POOLED_BRIER_' + key)
    _equal_number(python['four_minus_range_pooled_brier'], js_pooled['four_minus_range'], 'POOLED_DELTA')
    return {'protocol': 'VETO_ZERO_FROZEN_JS_PYTHON_PARITY_V1',
            'parity': 'PASS_WITHIN_1E-7', 'test_rows': js_pooled['test_rows'],
            'events': js_pooled['events'], 'folds': len(ps),
            'source_binding': source_binding,
            'stable_incremental_edge': False, 'validated_alpha': False,
            'independent_replication': False, 'trading_admission': 'DENIED',
            'warning': 'Cross-engine agreement on one retrospective source is not forward market validation'}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Verify frozen VETO Python vs JS retrospective result parity')
    parser.add_argument('--python', required=True)
    parser.add_argument('--js', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--archive-dir', required=True, help='Exact original archived candle directory')
    args = parser.parse_args(argv)
    try:
        result = compare(json.loads(Path(args.python).read_text('utf8')),
                         json.loads(Path(args.js).read_text('utf8')), archive_dir=args.archive_dir)
        dest = Path(args.out)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open('x', encoding='utf8') as file:
            json.dump(result, file, indent=2, sort_keys=True)
            file.write('\n')
        print(json.dumps(result, indent=2))
        return 0
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print('VETO ZERO parity rejected: ' + str(exc), file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
