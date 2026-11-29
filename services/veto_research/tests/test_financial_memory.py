import copy
import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from veto_research import financial_memory as fm
from veto_research.market import canonical,digest
from test_market_brief import BASE, fixture, brief, STEP


def observation(offset=0, close=None, flat=False):
    result=brief(fixture(offset=offset),cutoff=BASE+(80+offset)*STEP)
    # Scenario-specific synthetic fixtures. No provider or predictive evidence.
    if close is not None:
        result["facts"]["close"]=close
    h=result["hypothesis"]
    if flat:
        h.update(direction="FLAT",confirmation=None,invalidation=None)
    else:
        price=result["facts"]["close"]
        h.update(direction="UP",confirmation={"metric":"closed_price","operator":">","threshold":price+10},
                 invalidation={"metric":"closed_price","operator":"<","threshold":max(1,price-10)})
    return result


def step(current,previous=None):
    current["financial_memory"]=fm.advance(current,previous)
    return current


class FinancialMemoryTests(unittest.TestCase):
    def test_multiple_open_scenarios_and_terminal_once(self):
        first=step(observation(0,100))
        second=step(observation(1,105),first)
        self.assertEqual(len(second["financial_memory"]["active"]),2)
        third=step(observation(2,112),second)
        memory=third["financial_memory"]
        self.assertEqual(memory["counts_now"]["CONFIRMED_CONDITION"],1)
        origin=first["financial_memory"]["active"][0]["id"]
        self.assertEqual(memory["resolved_now"][0]["hypothesis_id"],origin)
        fourth=step(observation(3,120),third)
        self.assertNotIn(origin,[r["hypothesis_id"] for r in fourth["financial_memory"]["resolved_now"]])

    def test_invalidated_and_gap_not_inferred(self):
        first=step(observation(0,100))
        second=step(observation(1,89),first)
        self.assertEqual(second["financial_memory"]["counts_now"]["INVALIDATED_CONDITION"],1)
        gap=step(observation(3,120),first)
        self.assertEqual(gap["financial_memory"]["counts_now"]["INCONCLUSIVE_GAP"],1)
        self.assertEqual(gap["financial_memory"]["missing_hourly_observations"],2)
        self.assertEqual(gap["financial_memory"]["counts_now"]["CONFIRMED_CONDITION"],0)

    def test_horizon_bounded_and_expiry(self):
        prev=None
        for hour in range(26):
            prev=step(observation(hour,100),prev)
            self.assertLessEqual(len(prev["financial_memory"]["active"]),24)
            if hour>=24:
                self.assertEqual(prev["financial_memory"]["counts_now"]["EXPIRED_UNRESOLVED"],1)

    def test_no_retroactive_legacy_hypotheses(self):
        prior=observation(0,100)
        result=step(observation(1,120),prior)["financial_memory"]
        self.assertEqual(len(result["active"]),1)
        self.assertEqual(result["resolved_now"],[])
        self.assertIsNone(result["previous_memory_evidence_id"])

    def test_flat_and_wrong_context_and_tamper(self):
        first=step(observation(0,100,flat=True))
        self.assertEqual(first["financial_memory"]["counts_now"]["NO_DIRECTION"],1)
        self.assertEqual(first["financial_memory"]["active"],[])
        with self.assertRaises(ValueError):
            fm.advance(observation(0,100),first)
        broken=copy.deepcopy(first)
        broken["evidence"]["id"]="a"*64
        with self.assertRaises(ValueError):
            fm.advance(observation(1,100),broken)
        original=step(observation(0,100))
        original["financial_memory"]["active"][0]["confirmation"]=1
        with self.assertRaises(ValueError):
            fm.advance(observation(1,100),original)

    def test_rehashed_latest_hypothesis_and_counts_rejected(self):
        first=step(observation(0,100))
        scenario=first["financial_memory"]["active"][0]
        scenario["confirmation"]=101
        scenario["id"]=fm._scenario_id(scenario)
        with self.assertRaisesRegex(ValueError,"checkpoint"):
            fm.advance(observation(1,105),first)
        first=step(observation(0,100))
        first["financial_memory"]["counts_now"]["CONFIRMED_CONDITION"]=1
        with self.assertRaisesRegex(ValueError,"checkpoint"):
            fm.advance(observation(1,105),first)

    def test_late_database_completion_cannot_confirm(self):
        first=step(observation(0,100))
        second=observation(1,120)
        m=fm.advance(second,first,previous_available_ms=BASE+81*STEP)
        self.assertEqual(m["counts_now"]["INCONCLUSIVE_GAP"],1)
        self.assertEqual(m["counts_now"]["CONFIRMED_CONDITION"],0)

    def test_hypothesis_not_yet_known_at_next_close(self):
        first=observation(0,100)
        e=first["evidence"]
        e["ingestion_time_ms"]=e["observation_time_ms"]+STEP
        e["id"]=digest(canonical({k:v for k,v in e.items() if k!="id"}))
        first=step(first)
        second=step(observation(1,120),first)
        self.assertEqual(second["financial_memory"]["counts_now"]["INCONCLUSIVE_GAP"],1)


if __name__=="__main__":
    unittest.main()
