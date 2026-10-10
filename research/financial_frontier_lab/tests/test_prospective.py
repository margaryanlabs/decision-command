"""Synthetic-only future-holdout tests. Dates are fixtures, not observed market claims."""
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest

from research.financial_frontier_lab.engine import Bar, read_bars
from research.financial_frontier_lab.prospective import (
    BAR_MS, DAY_MS, evaluate_holdout, freeze_plan,
)
from research.financial_frontier_lab.checkpoint import create_checkpoint, restore_checkpoint
from research.financial_frontier_lab.public_forward import public_forward_studies
from research.financial_frontier_lab.engine import Registry
from test_lab import bars


class ProspectiveTests(unittest.TestCase):
    TRAIN = 930

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.home = self.root / "research"
        self.home.mkdir()
        self.now = int(datetime(2026, 10, 10, 18, tzinfo=timezone.utc).timestamp() * 1000)
        self.base = self.now - self.TRAIN * BAR_MS
        self.symbol = "BTCUSDT"
        self.path = self.home / "binance_futures_BTCUSDT_15m.csv"
        self.write_csv(self.path, 0, self.TRAIN)
        _, sha = read_bars(self.path)
        receipt = {
            "venue": "BINANCE_USDM", "symbol": self.symbol,
            "csv": self.path.name, "csv_sha256": sha,
            "data_kind": "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2",
            "source": "https://fapi.binance.com/fapi/v1/klines",
            "fetched_at_ms": self.now,
        }
        self.path.with_suffix(".receipt.json").write_text(json.dumps(receipt))
        registry = Registry(self.home / "registry.sqlite3")
        registry.seed()
        registry.con.close()

    def write_csv(self, path, start, end):
        source = bars(end)
        with path.open("w", newline="") as f:
            w = csv.writer(f)
            w.writerow(Bar.__dataclass_fields__)
            for bar in source[start:end]:
                w.writerow([bar.open_ms + self.base, bar.open, bar.high, bar.low,
                            bar.close, bar.volume, bar.taker_buy_base])

    def plan(self):
        return freeze_plan(self.home, symbol=self.symbol, holdout_bars=96,
                           now_ms=self.now + 60_000)

    def future(self, plan):
        target = self.home / "prospective_future.csv"
        data = json.loads(Path(plan["path"]).read_text())
        target_end = data["holdoutStartOpenMs"] + data["holdoutObservationBars"] * BAR_MS
        future_n = int((target_end - self.now) / BAR_MS) + 1
        self.write_csv(target, self.TRAIN, self.TRAIN + future_n)
        return target, target_end + BAR_MS

    def test_freeze_binds_future_period_training_code_and_blocks_nowcast(self):
        plan = self.plan()
        data = json.loads(Path(plan["path"]).read_text())
        self.assertEqual(data["status"], "LOCAL_PREREGISTRATION_NOT_EXTERNAL_TIMESTAMPED")
        self.assertFalse(plan["externalTimestampAttested"])
        self.assertEqual(data["trainingClosedBars"], self.TRAIN)
        self.assertGreaterEqual(data["holdoutStartOpenMs"], self.now + DAY_MS)
        self.assertEqual(data["productionAdmission"], "BLOCKED")
        self.assertEqual(len(data["implementationSha256"]), 64)
        self.assertTrue((self.home / "datasets" / (data["trainingDataSha256"] + ".csv")).exists())
        self.assertTrue(self.plan()["idempotent"])
        planned = public_forward_studies(self.home)
        self.assertEqual(len(planned), 1)
        self.assertIsNone(planned[0]["result"])
        self.assertFalse(planned[0]["externalTimestampAttested"])

    def test_one_true_future_holdout_recomputes_without_refitting_future(self):
        plan = self.plan()
        future, ready = self.future(plan)
        with self.assertRaisesRegex(ValueError, "not yet observable"):
            evaluate_holdout(self.home, plan_id=plan["planSha256"],
                             future_csv=future, now_ms=ready - 1)
        result = evaluate_holdout(self.home, plan_id=plan["planSha256"],
                                  future_csv=future, now_ms=ready)
        self.assertEqual(result["observations"], 96)
        self.assertEqual(result["status"],
                         "PROSPECTIVE_SINGLE_HOLDOUT_EXPLORATORY_NOT_INDEPENDENTLY_REPLICATED")
        self.assertFalse(result["externalTimestampAttested"])
        self.assertFalse(result["multipleTestingControlled"])
        self.assertFalse(result["independentReplication"])
        self.assertEqual(result["scientificDiscoveries"], [])
        self.assertEqual(result["productionAdmission"], "BLOCKED")
        self.assertTrue((self.home / "prospective-datasets" /
                         (result["futureDataSha256"] + ".csv")).exists())
        second = evaluate_holdout(self.home, plan_id=plan["planSha256"],
                                  future_csv=future, now_ms=ready + BAR_MS)
        self.assertTrue(second["idempotentReplay"])
        self.assertEqual(result["resultSha256"], second["resultSha256"])
        audited = public_forward_studies(self.home)
        self.assertEqual(len(audited), 1)
        self.assertEqual(audited[0]["result"]["observations"], 96)
        self.assertEqual(audited[0]["status"], "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED")

    def test_tampered_preregistration_and_wrong_future_time_fail(self):
        plan = self.plan()
        future, ready = self.future(plan)
        broken = self.home / "missing_first_future.csv"
        raw = future.read_text().splitlines()
        broken.write_text("\n".join([raw[0]] + raw[2:]) + "\n")
        with self.assertRaisesRegex(ValueError, "frozen time boundaries"):
            evaluate_holdout(self.home, plan_id=plan["planSha256"],
                             future_csv=broken, now_ms=ready)
        name = Path(plan["path"])
        doc = json.loads(name.read_text())
        doc["holdoutStartOpenMs"] -= BAR_MS
        name.write_text(json.dumps(doc))
        with self.assertRaisesRegex(ValueError, "Tampered or renamed"):
            evaluate_holdout(self.home, plan_id=plan["planSha256"],
                             future_csv=future, now_ms=ready)

    def test_future_source_corruption_is_never_released_as_science(self):
        plan = self.plan()
        future, ready = self.future(plan)
        future.write_text(future.read_text() + "garbage\n")
        with self.assertRaises((ValueError, TypeError)):
            evaluate_holdout(self.home, plan_id=plan["planSha256"],
                             future_csv=future, now_ms=ready)
        self.assertFalse((self.home / "prospective-results").exists())

    def test_frozen_prospective_files_survive_checkpoint_without_public_promotion(self):
        plan = self.plan()
        archive = self.root / "checkpoint.zip"
        checkpoint = create_checkpoint(self.home, archive)
        restored = self.root / "restored"
        restore_checkpoint(archive, restored)
        frozen = restored / "preregistrations" / (plan["planSha256"] + ".json")
        self.assertTrue(frozen.is_file())
        self.assertEqual(json.loads(frozen.read_text())["planSha256"], plan["planSha256"])
        self.assertEqual(checkpoint["productionAdmission"], "BLOCKED")


if __name__ == "__main__":
    unittest.main()
