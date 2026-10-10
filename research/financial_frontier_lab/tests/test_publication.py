"""Public publication pipeline contract: no manufactured research evidence or private LLM content."""
import csv
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.autonomy import run_cycle
from research.financial_frontier_lab.engine import Bar, Registry, digest
from research.financial_frontier_lab.publication import (
    build_public_ledger, publish_public_ledger,
)
from test_lab import bars


class PublicLedgerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name) / "research"
        self.out = Path(self.tmp.name) / "website" / "frontier-ledger-v1.json"

    def seed(self):
        reg = Registry(self.home / "registry.sqlite3")
        reg.seed()
        reg.con.close()

    def run_one_synthetic_cycle(self):
        path = Path(self.tmp.name) / "SYNTHETIC_ONLY.csv"
        with path.open("w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(Bar.__dataclass_fields__)
            for row in bars(460):
                writer.writerow([getattr(row, field) for field in Bar.__dataclass_fields__])
        return run_cycle(path, source="SYNTHETIC_TEST_ONLY", home=self.home)

    def test_refuses_no_registry_and_no_approval(self):
        with self.assertRaisesRegex(ValueError, "approval|approve"):
            publish_public_ledger(self.home, self.out, approve=False)
        with self.assertRaisesRegex(ValueError, "Real initialized"):
            build_public_ledger(self.home)
        self.assertFalse(self.out.exists())

    def test_seed_only_publishes_two_hypotheses_and_zero_executed_activity(self):
        self.seed()
        payload = build_public_ledger(self.home, generated_at_utc="2026-10-10T12:00:00Z")
        self.assertEqual(payload["schemaVersion"], "frontier-public-ledger-v1")
        self.assertEqual(len(payload["hypotheses"]), 2)
        for name in ("experiments", "cycles", "missions", "questions", "agentActivity", "workerRuns"):
            self.assertEqual(payload[name], [])
        self.assertEqual(payload["verifiedDiscoveries"], 0)
        self.assertEqual(payload["tradeAuthority"], "BLOCKED")
        self.assertEqual(payload["publicationMode"], "REVIEWED_LOCAL_LEDGER_EXPORT")
        import hashlib
        placeholder = {**payload, "snapshotSha256": "0" * 64}
        encoded = json.dumps(placeholder, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
        self.assertEqual(payload["snapshotSha256"], hashlib.sha256(encoded.encode()).hexdigest())
        result = publish_public_ledger(self.home, self.out, approve=True)
        self.assertEqual(result["status"], "LOCAL_FILE_WRITTEN_REVIEW_BEFORE_GIT_COMMIT")
        self.assertTrue(self.out.exists())
        self.assertEqual(json.loads(self.out.read_text())["experiments"], [])

    def test_real_synthetic_run_yields_real_ledger_provenance_but_no_live_claim(self):
        cycle = self.run_one_synthetic_cycle()
        reviewed = build_public_ledger(self.home, generated_at_utc="2026-10-10T12:00:00Z")
        self.assertEqual(len(reviewed["experiments"]), 1)
        self.assertEqual(len(reviewed["cycles"]), 1)
        self.assertEqual(len(reviewed["questions"]), 1)
        self.assertEqual(reviewed["cycles"][0]["id"], cycle["cycle_id"])
        self.assertEqual(reviewed["experiments"][0]["dataSha256"], cycle["identity"]["dataset_sha256"])
        self.assertTrue(reviewed["cycles"][0]["redTeamCompleted"])
        self.assertTrue(reviewed["cycles"][0]["negativeControlsCompleted"])
        self.assertEqual(reviewed["verifiedDiscoveries"], 0)
        self.assertEqual(reviewed["tradeAuthority"], "BLOCKED")
        self.assertNotIn("SYNTHETIC_TEST_ONLY", json.dumps(reviewed))

    def test_model_response_text_is_never_published(self):
        cycle = self.run_one_synthetic_cycle()
        dirname = self.home / "agent-reviews"
        dirname.mkdir(parents=True)
        review = {
            "cycle_id": cycle["cycle_id"], "created_at_utc": "2026-10-10T12:00:00Z",
            "scientific_status": "UNVERIFIED_AI_OPINIONS",
            "trading_authority": False,
            "results": [{"role": "mathematical_theorist", "status": "UNVERIFIED_AI_PROPOSAL",
                         "text": "THIS PRIVATE UNREVIEWED RESEARCH RESPONSE MUST NEVER BE PUBLISHED"}],
        }
        review["sha256"] = digest(review)
        (dirname / "test.json").write_text(json.dumps(review))
        published = build_public_ledger(self.home)
        self.assertEqual(len(published["agentActivity"]), 1)
        self.assertNotIn("PRIVATE UNREVIEWED", json.dumps(published))
        self.assertEqual(published["agentActivity"][0]["status"], "UNVERIFIED_AI_PROPOSAL")
        review["results"][0]["text"] = "TAMPER"
        (dirname / "test.json").write_text(json.dumps(review))
        with self.assertRaisesRegex(ValueError, "Tampered"):
            build_public_ledger(self.home)

    def test_reviewed_worker_failure_metadata_is_redacted_and_never_a_discovery(self):
        self.seed()
        folder = self.home / "worker-runs"
        folder.mkdir(parents=True)
        run = {
            "schema": "financial-frontier-research-worker-v0.6",
            "runId": "run-failed-fixture",
            "status": "FAILED_CLOSED",
            "stage": "PUBLIC_MARKET_ACQUISITION",
            "startedAtUtc": "2026-10-10T12:00:00Z",
            "finishedAtUtc": "2026-10-10T12:00:01Z",
            "budget": {"max_llm_calls": 0, "max_trade_calls": 0},
            "assetsRequested": ["BTCUSDT"],
            "acquired": [],
            "missionId": None,
            "researchAuthority": "RESEARCH_ONLY",
            "tradingAuthority": "BLOCKED",
            "scientificDiscoveries": [],
            "publicPublication": "MANUAL_APPROVAL_REQUIRED_NOT_PERFORMED",
            "callsUsed": {"http": 1, "llm": 0, "trade": 0},
            "errorClass": "OSError",
            "hiddenRawError": "DO_NOT_PUBLISH_PRIVATE_DETAILS",
        }
        run["sha256"] = digest(run)
        filename = folder / "run-failed-fixture.json"
        filename.write_text(json.dumps(run))
        result = build_public_ledger(self.home)
        self.assertEqual(len(result["workerRuns"]), 1)
        self.assertEqual(result["workerRuns"][0]["status"], "FAILED_CLOSED")
        self.assertEqual(result["workerRuns"][0]["missionId"], None)
        self.assertNotIn("PRIVATE_DETAILS", json.dumps(result))
        self.assertEqual(result["verifiedDiscoveries"], 0)
        run["tradingAuthority"] = "ALLOW"
        run["sha256"] = digest({k: v for k, v in run.items() if k != "sha256"})
        filename.write_text(json.dumps(run))
        with self.assertRaisesRegex(ValueError, "Unsafe"):
            build_public_ledger(self.home)

    def test_changed_database_row_fails_closed(self):
        self.run_one_synthetic_cycle()
        con = sqlite3.connect(self.home / "registry.sqlite3")
        with con:
            con.execute("UPDATE experiments SET payload_sha256=? ", ("0" * 64,))
        con.close()
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            build_public_ledger(self.home)


if __name__ == "__main__":
    unittest.main()
