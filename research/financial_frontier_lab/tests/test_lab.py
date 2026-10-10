"""Offline-only lab contract tests; synthetic fixtures do not establish alpha."""
import csv
import math
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.agents import review
from research.financial_frontier_lab.engine import Bar, Registry, read_bars, run_e1a, digest


def bars(n=460):
    """Deterministic synthetic 15m candles with time-aligned taker flows."""
    last = 100.0
    result = []
    for i in range(n):
        move = .0015 * math.sin(i / 6) + .0006 * math.sin(i / 11) + (0.006 if i % 37 == 0 else 0)
        close = last * math.exp(move)
        result.append(Bar(i * 900_000, last, max(last, close) * 1.001,
                          min(last, close) * 0.999, close, 100.0, 48.0 + (i % 5)))
        last = close
    return result


def csv_file(path, rows):
    with path.open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(Bar.__dataclass_fields__)
        for row in rows:
            writer.writerow([getattr(row, x) for x in Bar.__dataclass_fields__])


class LabTests(unittest.TestCase):
    def test_offline_run_has_leakage_boundary_and_denies_production(self):
        report = run_e1a(bars(), data_sha256="a" * 64, source="SYNTHETIC_TEST_ONLY")
        self.assertEqual(report["authority"], "RESEARCH_ONLY")
        self.assertEqual(report["data_kind"], "OHLCV_AND_AGGREGATE_TAKER_FLOW_NOT_HISTORICAL_L2")
        self.assertGreater(report["samples"]["test"], 40)
        self.assertLess(report["chronology_ms"]["last_train_label_available"], report["chronology_ms"]["first_test_feature"])
        self.assertEqual(review(report)["deployment_gate"], "BLOCKED")
        self.assertEqual(report["result_sha256"], digest({k: v for k,v in report.items() if k != "result_sha256"}))

    def test_future_appends_do_not_change_existing_run_when_not_in_input(self):
        input_bars = bars()
        r1 = run_e1a(input_bars, data_sha256="a" * 64, source="SYNTHETIC")
        r2 = run_e1a(bars(), data_sha256="a" * 64, source="SYNTHETIC")
        self.assertEqual(r1, r2)

    def test_discontinuous_and_invalid_data_fail_closed(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "data.csv"
            rows = bars(460)
            csv_file(path, rows)
            loaded, checksum = read_bars(path)
            self.assertEqual(len(loaded), len(rows))
            self.assertEqual(len(checksum), 64)
            csv_file(path, rows[:200] + rows[201:])
            with self.assertRaisesRegex(ValueError, "Missing, duplicated"):
                read_bars(path)
            csv_file(path, rows[:30] + [rows[29]] + rows[31:])
            with self.assertRaisesRegex(ValueError, "Missing, duplicated"):
                read_bars(path)

    def test_registry_retains_existing_e1_and_rejects_changed_reports(self):
        with tempfile.TemporaryDirectory() as temp:
            reg = Registry(Path(temp) / "registry.db")
            reg.seed()
            reg.seed()
            self.assertEqual(len(reg.summary()["hypotheses"]), 2)
            self.assertEqual(reg.summary()["experiments"], [])
            report = run_e1a(bars(), data_sha256="b" * 64, source="SYNTHETIC")
            self.assertTrue(reg.record(report))
            self.assertFalse(reg.record(report))
            altered = {**report, "status": "CONFIRMED_DISCOVERY"}
            with self.assertRaisesRegex(ValueError, "immutable"):
                reg.record(altered)
            reg.con.close()


if __name__ == "__main__":
    unittest.main()
