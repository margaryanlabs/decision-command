"""Unit tests of an explicit research worker (fake public feed, NO HTTP)."""
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from research.financial_frontier_lab.engine import Bar
from research.financial_frontier_lab.worker import WorkerBudget, run_worker
from research.financial_frontier_lab.publication import build_public_ledger
from test_lab import bars


def mocked_fetch(*, acquired_ms: int, stale_ms: int = 0, failure: bool = False):
    def fake_fetch(path: Path, *, symbol: str, limit: int):
        if failure:
            raise OSError("NEVER_PUBLISH_PRIVATE_NETWORK_ERROR_BODY")
        if limit != 1000:
            raise AssertionError("Unexpected market request")
        # 950 continuous, CLOSED synthetic 15-minute bars with no future features.
        sample = bars(950)
        # Advance the synthetic series by one day so stale timestamps remain positive.
        sample = [Bar(row.open_ms + 86_400_000 - stale_ms, row.open, row.high, row.low, row.close,
                      row.volume, row.taker_buy_base) for row in sample]
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("w", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(Bar.__dataclass_fields__)
            for row in sample:
                writer.writerow([getattr(row, field) for field in Bar.__dataclass_fields__])
        checksum = hashlib.sha256(path.read_bytes()).hexdigest()
        receipt = {
            "venue": "BINANCE_USDM", "symbol": symbol, "csv": path.name,
            "csv_sha256": checksum, "fetched_at_ms": acquired_ms,
            "acquired_at_utc": datetime.fromtimestamp(acquired_ms / 1000, timezone.utc).isoformat(),
            "source": "https://fapi.binance.com/fapi/v1/klines",
            "data_kind": "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2",
        }
        path.with_suffix(".receipt.json").write_text(json.dumps(receipt))
        return {"status": "READ_ONLY_FETCH", "symbol": symbol, "csv_sha256": checksum}
    return fake_fetch


class ResearchWorkerTests(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory()
        self.addCleanup(self.t.cleanup)
        self.home = Path(self.t.name) / "research"
        self.acquired_ms = 950 * 900_000 + 86_400_000 + 15 * 60_000

    def test_no_public_http_without_explicit_approval(self):
        calls = []
        def stub(*args, **kwargs):
            calls.append(1)
            raise AssertionError("NETWORK MUST NOT RUN")
        with self.assertRaisesRegex(ValueError, "approval"):
            run_worker(self.home, allow_public_network=False, fetcher=stub)
        self.assertEqual(calls, [])
        self.assertFalse(self.home.exists())

    def test_complete_single_asset_cycle_has_immutable_receipt_and_no_trades(self):
        result = run_worker(self.home, symbols=("BTCUSDT",), allow_public_network=True,
            fetcher=mocked_fetch(acquired_ms=self.acquired_ms),
            budget=WorkerBudget(max_assets=1, max_fetch_calls=1),
            now_ms=self.acquired_ms)
        self.assertEqual(result["status"], "EXPLORATORY_COMPLETE_REVIEW_REQUIRED")
        self.assertEqual(result["scientificDiscoveries"], [])
        self.assertEqual(result["tradingAuthority"], "BLOCKED")
        self.assertEqual(result["publicPublication"], "MANUAL_APPROVAL_REQUIRED_NOT_PERFORMED")
        self.assertEqual(result["callsUsed"], {"http": 1, "llm": 0, "trade": 0})
        self.assertFalse((self.home / ".worker.lock").exists())
        self.assertEqual(len(list((self.home / "missions").glob("*.json"))), 1)
        frozen = list((self.home / "datasets").glob("*.csv"))
        self.assertEqual(len(frozen), 1)
        self.assertEqual(frozen[0].stem, result["acquired"][0]["dataSha256"])
        self.assertEqual(len(list((self.home / "worker-runs").glob("*.json"))), 1)
        archives = list((self.home / "scientific-memory").glob("*.json"))
        self.assertEqual(len(archives), 1)
        self.assertEqual(result["scientificMemorySha256"], archives[0].stem)
        self.assertFalse(json.loads(archives[0].read_text())["independentReplication"])
        public = build_public_ledger(self.home)
        self.assertIsNotNone(public["memorySummary"])
        self.assertEqual(public["memorySummary"]["missionCount"], 1)
        self.assertFalse(public["memorySummary"]["independentReplication"])
        self.assertEqual(public["verifiedDiscoveries"], 0)
        run = json.loads(next((self.home / "worker-runs").glob("*.json")).read_text())
        self.assertEqual(run["sha256"], result["sha256"])

    def test_market_access_failure_records_safe_reason_without_private_body(self):
        with self.assertRaises(OSError):
            run_worker(self.home, symbols=("BTCUSDT",), allow_public_network=True,
                fetcher=mocked_fetch(acquired_ms=self.acquired_ms, failure=True),
                budget=WorkerBudget(max_assets=1, max_fetch_calls=1),
                now_ms=self.acquired_ms)
        files = list((self.home / "worker-runs").glob("*.json"))
        self.assertEqual(len(files), 1)
        record = json.loads(files[0].read_text())
        self.assertEqual(record["status"], "FAILED_CLOSED")
        self.assertEqual(record["errorClass"], "OSError")
        self.assertEqual(record["callsUsed"]["http"], 1)
        self.assertNotIn("PRIVATE_NETWORK", files[0].read_text())
        self.assertFalse((self.home / ".worker.lock").exists())
        self.assertFalse((self.home / "missions").exists())

    def test_stale_price_data_refused(self):
        # Introduce a 3-hour time lag while retaining a strictly continuous feed.
        with self.assertRaisesRegex(ValueError, "Stale market data"):
            run_worker(self.home, symbols=("BTCUSDT",), allow_public_network=True,
                fetcher=mocked_fetch(acquired_ms=self.acquired_ms, stale_ms=180 * 60_000),
                budget=WorkerBudget(max_assets=1, max_fetch_calls=1),
                now_ms=self.acquired_ms)
        self.assertFalse((self.home / "missions").exists())
        record = json.loads(next((self.home / "worker-runs").glob("*.json")).read_text())
        self.assertEqual(record["status"], "FAILED_CLOSED")

    def test_duplicate_markets_and_paid_actions_rejected_before_fetch(self):
        for symbols, budget in [
            (("BTCUSDT", "BTCUSDT"), WorkerBudget()),
            (("BTCUSDT", "ETHUSDT"), WorkerBudget(max_assets=1)),
            (("BTCUSDT",), WorkerBudget(max_llm_calls=1)),
            (("BTCUSDT",), WorkerBudget(max_trade_calls=1)),
            (("BTCUSDT",), WorkerBudget(max_fetch_calls=0)),
        ]:
            with self.subTest(symbols=symbols, budget=budget), self.assertRaises(ValueError):
                run_worker(self.home, symbols=symbols, allow_public_network=True,
                    fetcher=lambda *args, **kwargs: self.fail("Should never fetch"), budget=budget)
        self.assertFalse(self.home.exists())

    def test_concurrent_lock_cannot_be_overwritten(self):
        self.home.mkdir(parents=True)
        lock = self.home / ".worker.lock"
        lock.write_text("another-worker")
        with self.assertRaisesRegex(ValueError, "concurrent"):
            run_worker(self.home, symbols=("BTCUSDT",), allow_public_network=True,
                fetcher=lambda *args, **kwargs: self.fail("Should never fetch"),
                budget=WorkerBudget(max_assets=1, max_fetch_calls=1))
        self.assertEqual(lock.read_text(), "another-worker")


if __name__ == "__main__":
    unittest.main()
