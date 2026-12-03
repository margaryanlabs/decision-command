import unittest
from unittest.mock import patch
from veto_research import native_replay_benchmark as replay
from veto_research.native_dev_benchmark import cases, run
from veto_research.model_gateway import plan


class BenchmarkTests(unittest.TestCase):
    def test_matrix(self):
        rows=list(cases())
        self.assertEqual(len(rows),81)
        self.assertEqual(len({r[0] for r in rows}),81)
        for symbol in ('BTCUSDT','ETHUSDT','SOLUSDT'):
            self.assertEqual(sum(r[1]==symbol for r in rows),27)
    def test_native_run(self):
        r=run()
        self.assertEqual((r['cases'],r['native_calls'],r['passed']),(81,162,81))
        self.assertIsNone(r['competitor_scores']);self.assertFalse(r['independent_holdout_verified'])
    def test_missing_keeps_denominator(self):
        r=run(lambda *a,**k:{'state':'UNAVAILABLE'})
        self.assertEqual((r['cases'],r['passed']),(81,0))
    def test_wrong_direction_detected(self):
        def corrupt(*a,**k):
            r=plan(*a,**k);r['native']['payload']['facts']['direction_1h']='UNKNOWN';return r
        self.assertEqual(run(corrupt)['passed'],0)
    def test_locale_drift_detected(self):
        def drift(*a,**k):
            r=plan(*a,**k)
            if k['locale']=='ru':r['native']['payload']['limitations']=[]
            return r
        self.assertEqual(run(drift)['passed'],0)
    def test_authority_rejected(self):
        def wrong(*a,**k):
            r=plan(*a,**k);r['provider_execution_authorized']=True;return r
        self.assertEqual(run(wrong)['passed'],0)
    def test_repeatability(self):
        self.assertEqual(run(),run())


class NativeReplayTests(unittest.TestCase):
    def test_original_verifier_and_dialogue_against_raw_archives(self):
        report = replay.run()
        self.assertEqual((report["cases"], report["passed"], report["failed"]), (50, 50, 0))
        self.assertEqual((report["dialogue_calls"], report["gateway_calls"]), (100, 100))
        self.assertEqual(set(report["scenario_counts"].values()), {5})
        self.assertEqual(len({row["case_id"] for row in report["outcomes"]}), 50)
        self.assertEqual({row["symbol"] for row in report["outcomes"]}, {"BTCUSDT", "ETHUSDT", "SOLUSDT"})
        self.assertFalse(report["independent_holdout_verified"])

    def test_wrong_numeric_gold_fails_both_locales_and_keeps_denominator(self):
        case = next(replay.cases())
        gold = replay._oracle(case)
        gold["close"] += 1
        with patch.object(replay, "cases", return_value=[case]), patch.object(replay, "_oracle", return_value=gold):
            report = replay.run()
        self.assertEqual((report["cases"], report["passed"], report["failed"], report["status"]), (1, 0, 1, "FAIL"))
        for checks in report["outcomes"][0]["locales"].values():
            self.assertFalse(checks["numeric_facts"])
            self.assertFalse(checks["rendered_facts"])
            self.assertTrue(checks["evidence_binding"])


if __name__=='__main__':unittest.main()
