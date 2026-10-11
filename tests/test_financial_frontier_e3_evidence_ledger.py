"""Synthetic ledger tests; no external attestation."""
import json
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_evidence_ledger import (
    EvidenceLedgerError, append_evidence, publication_gate, verify_ledger,
)


class TestEvidenceLedger(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name) / "ledger.jsonl"
        self.payload = {"experiment_id": "synthetic",
                        "protocol_sha256": "a" * 64,
                        "result_status": "NOT_SUPPORTED"}

    def test_append_chain(self):
        first = append_evidence(self.path, self.payload)
        second = append_evidence(self.path, self.payload)
        self.assertEqual(second["previous_sha256"], first["entry_sha256"])
        self.assertEqual(verify_ledger(self.path)["entries"], 2)

    def test_detect_payload_tampering(self):
        append_evidence(self.path, self.payload)
        content = self.path.read_text()
        self.path.write_text(content.replace("NOT_SUPPORTED", "SUPPORTED"))
        with self.assertRaises(EvidenceLedgerError):
            verify_ledger(self.path)

    def test_detect_truncation_if_head_known_externally(self):
        append_evidence(self.path, self.payload)
        known_head = verify_ledger(self.path)["head_sha256"]
        append_evidence(self.path, self.payload)
        self.assertNotEqual(known_head, verify_ledger(self.path)["head_sha256"])

    def test_publication_gate_never_promotes_self_assertions(self):
        entry = append_evidence(self.path, self.payload)
        result = publication_gate(entry, external_preregistration=True,
            licensed_data_verified=True, sealed_holdout_verified=True,
            independent_replication_verified=True, reviewer_approved=True)
        self.assertFalse(result["publication_approved"])
        self.assertFalse(result["scientific_discovery"])

    def test_missing_metadata_rejected(self):
        with self.assertRaises(EvidenceLedgerError):
            append_evidence(self.path, {"experiment_id": "synthetic"})

    def test_corrupt_sequence_rejected(self):
        entry = append_evidence(self.path, self.payload)
        entry["sequence"] = 99
        self.path.write_text(json.dumps(entry) + "\n")
        with self.assertRaises(EvidenceLedgerError):
            verify_ledger(self.path)


if __name__ == "__main__":
    unittest.main()
