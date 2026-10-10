"""Only synthetic manifest fixtures; no claim of licensed data or real discovery."""
import hashlib
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_evidence_manifest import (
    AdmissionError, evidence_receipt, validate_manifest,
)


class TestEvidenceManifest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.raw = Path(self.tmp.name) / "fake.bin"
        self.raw.write_bytes(b"synthetic-test-not-market-data")
        self.manifest = dict(
            venue="example", instrument="TEST", contract="NONE",
            source_url="synthetic-fixture", license_id="TEST-ONLY",
            license_evidence="synthetic", start_utc="2026-01-01T00:00:00Z",
            end_utc="2026-01-02T00:00:00Z", snapshot_protocol="synthetic",
            delta_protocol="synthetic", sequence_semantics="synthetic",
            snapshot_bridge="synthetic", checksum_procedure="synthetic",
            reviewer="synthetic-test", reviewed_at_utc="2026-01-03T00:00:00Z",
            raw_sha256=hashlib.sha256(self.raw.read_bytes()).hexdigest(),
            license_verified=True, sequence_continuity_verified=True,
            independent_review_verified=True,
        )

    def test_synthetic_fixture_passes_engineering_gate(self):
        self.assertIn("MANIFEST_ADMITTED", evidence_receipt(self.manifest, str(self.raw)))

    def test_missing_license_rejected(self):
        self.manifest["license_verified"] = False
        with self.assertRaises(AdmissionError):
            validate_manifest(self.manifest, str(self.raw))

    def test_missing_independent_review_rejected(self):
        self.manifest["independent_review_verified"] = False
        with self.assertRaises(AdmissionError):
            validate_manifest(self.manifest, str(self.raw))

    def test_bad_hash_rejected(self):
        self.manifest["raw_sha256"] = "0" * 64
        with self.assertRaises(AdmissionError):
            validate_manifest(self.manifest, str(self.raw))

    def test_missing_continuity_rejected(self):
        self.manifest["sequence_continuity_verified"] = False
        with self.assertRaises(AdmissionError):
            validate_manifest(self.manifest, str(self.raw))


if __name__ == "__main__":
    unittest.main()
