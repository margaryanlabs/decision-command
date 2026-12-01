"""Explicit offline archive acceptance; no network acquisition or release authority."""
import argparse
import json
from pathlib import Path

from .gateway_replay_audit import audit, read_manifest
from .hypothesis_book import identity


def run_report(manifest_path, expected_sha256, objects):
    if not identity(expected_sha256):
        raise ValueError('expected manifest SHA-256 required')
    manifest = read_manifest(manifest_path, expected_sha256=expected_sha256)
    report = audit(manifest, objects)
    return {**report, 'manifest_sha256': expected_sha256,
            'manifest_integrity_verified': True, 'provenance_verified': False,
            'production_release_authorized': False,
            'provider_execution_authorized': False}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--sha256', required=True)
    parser.add_argument('--objects', required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        if not args.objects.is_dir():
            raise ValueError('archive directory required')
        from .objects import FilesystemObjects
        report = run_report(args.manifest, args.sha256, FilesystemObjects(args.objects))
    except (ValueError, OSError, TypeError, ImportError, RecursionError):
        print(json.dumps({'state': 'HOLD', 'reason': 'ARCHIVE_INPUT_UNAVAILABLE',
                          'production_release_authorized': False,
                          'provider_execution_authorized': False}))
        return 3
    print(json.dumps(report, sort_keys=True, allow_nan=False))
    return 0 if report['state'] == 'ALL_DECLARED_CASES_REPLAYED' else 2


if __name__ == '__main__':
    raise SystemExit(main())
