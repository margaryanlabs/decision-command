"""Offline synthetic continuity tests. A forged fixture never counts as market science."""
import json
from pathlib import Path
import tempfile
import unittest

from research.financial_frontier_lab.engine import digest
from research.financial_frontier_lab.memory import compute_memory, save_memory

STEP = 900_000


class ScientificMemoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        (self.home / "missions").mkdir()

    def add_mission(self, id_, *, symbol="BTCUSDT", begin=0, bars=900,
                    delta=0.001, sha="a" * 64, ci=None):
        ci = ci or [-0.002, 0.003]
        payload = {
            "mission_id": id_,
            "status": "OFFLINE_EXPLORATORY_EVALUATED",
            "production_gate": "BLOCKED",
            "trading_authority": False,
            "cross_asset_diagnostics": {"scientific_discoveries": []},
            "runs": [{
                "symbol": symbol,
                "first_open_ms": begin * STEP,
                "last_open_ms": (begin + bars - 1) * STEP,
                "closed_bars": bars, "data_sha256": sha,
                "brier_delta": delta, "descriptive_ci": ci,
                "approval": "RESEARCH_ONLY_NOT_FOR_VETO",
            }],
        }
        payload["payload_sha256"] = digest(payload)
        (self.home / "missions" / f"{id_}.json").write_text(json.dumps(payload))
        return payload

    def test_realistic_overlapping_windows_do_not_count_as_independent_replication(self):
        self.add_mission("A", begin=0, sha="a" * 64, delta=.001)
        self.add_mission("B", begin=10, sha="b" * 64, delta=-.001)
        memory = compute_memory(self.home)
        self.assertEqual(len(memory["assetMemory"]), 1)
        btc = memory["assetMemory"][0]
        self.assertEqual(btc["uniqueTimeBars"], 910)
        self.assertEqual(btc["totalObservedBars"], 1800)
        self.assertEqual(btc["observations"][0]["newBarsRelativeToPriorMissions"], 900)
        self.assertEqual(btc["observations"][1]["newBarsRelativeToPriorMissions"], 10)
        self.assertEqual(btc["observations"][1]["overlapFraction"], round(890 / 900, 6))
        self.assertTrue(btc["mixedDeltaSigns"])
        self.assertEqual(memory["qualityFlags"]["highOverlapObservations"], 1)
        self.assertEqual(memory["qualityFlags"]["descriptiveIntervalsIncludingZero"], 2)
        self.assertFalse(memory["independentReplication"])
        self.assertEqual(memory["scientificDiscoveries"], [])
        self.assertEqual(memory["productionAdmission"], "BLOCKED")
        self.assertIn("FF-MEMORY-OVERLAP", {q["id"] for q in memory["nextResearchQuestions"]})
        self.assertIn("FF-MEMORY-REGIME", {q["id"] for q in memory["nextResearchQuestions"]})

    def test_fully_reused_sample_is_not_counted_twice(self):
        self.add_mission("A", sha="a" * 64)
        self.add_mission("B", sha="a" * 64)
        memory = compute_memory(self.home)
        self.assertEqual(memory["assetMemory"][0]["uniqueTimeBars"], 900)
        self.assertEqual(memory["qualityFlags"]["fullyOverlappingRetests"], 1)
        self.assertTrue(memory["assetMemory"][0]["observations"][1]["exactRepeatedDataset"])
        first = save_memory(self.home)
        second = save_memory(self.home)
        self.assertTrue(first["newArchive"])
        self.assertFalse(second["newArchive"])
        self.assertEqual(first["memorySha256"], second["memorySha256"])
        self.assertTrue(Path(first["contentAddressedArchive"]).exists())

    def test_separate_asset_keeps_separate_coverage_and_no_independence_claim(self):
        self.add_mission("M1", symbol="ETHUSDT", sha="c" * 64)
        self.add_mission("M2", symbol="SOLUSDT", sha="d" * 64)
        memory = compute_memory(self.home)
        self.assertEqual([row["symbol"] for row in memory["assetMemory"]], ["ETHUSDT", "SOLUSDT"])
        self.assertFalse(memory["independentReplication"])

    def test_tamper_or_gaps_fail_closed(self):
        result = self.add_mission("X")
        result["runs"][0]["last_open_ms"] += STEP
        (self.home / "missions" / "X.json").write_text(json.dumps(result))
        with self.assertRaisesRegex(ValueError, "Untrusted"):
            compute_memory(self.home)
        result["payload_sha256"] = digest({k: v for k, v in result.items() if k != "payload_sha256"})
        (self.home / "missions" / "X.json").write_text(json.dumps(result))
        with self.assertRaisesRegex(ValueError, "Invalid contiguous"):
            compute_memory(self.home)

    def test_no_mission_has_empty_data_without_concocted_discoveries(self):
        empty = compute_memory(self.home)
        self.assertTrue(empty["noMissionEvidence"])
        self.assertEqual(empty["assetMemory"], [])
        self.assertEqual(empty["scientificDiscoveries"], [])
        self.assertEqual(empty["qualityFlags"]["highOverlapObservations"], 0)


if __name__ == "__main__":
    unittest.main()
