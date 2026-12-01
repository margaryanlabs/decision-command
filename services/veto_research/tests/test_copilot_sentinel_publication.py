"""COP-013A: synthetic transaction-contract fixtures, not live PostgreSQL acceptance."""
import unittest
from unittest.mock import Mock, patch
from test_scenario_sentinel import watch, observation
from veto_research import scenario_sentinel as s

class SentinelPublicationContract(unittest.TestCase):
    def test_publication_updates_only_waiting_rows_and_exact_evidence(self):
        brief = observation(price=186)
        evidence = brief["evidence"]
        conn = Mock()
        conn.execute.return_value.fetchone.return_value = {
            "evidence_id": evidence["id"], "close_price":186}
        conn.execute.return_value.fetchall.return_value = [
            watch(id="watch-a", actor="actor-a"),
            watch(id="watch-b", actor="actor-b", direction="DOWN",
                  confirmation=175, invalidation=185)]
        with patch.object(s,"enabled",return_value=True):
            self.assertEqual(s.publish(conn,brief),2)
        calls = conn.execute.call_args_list
        self.assertIn("state='WATCHING' and last_observed_ms<%s",calls[3].args[0])
        self.assertIn("for update",calls[3].args[0])
        self.assertEqual(calls[4].args[1],("CONFIRMED",evidence["observation_time_ms"],evidence["id"],186,"watch-a"))
        self.assertEqual(calls[5].args[1],("INVALIDATED",evidence["observation_time_ms"],evidence["id"],186,"watch-b"))
        self.assertIn("where id=%s and state='WATCHING'",calls[4].args[0])
    def test_foreign_cancel_has_no_update(self):
        conn=Mock()
        conn.execute.return_value.fetchone.return_value=None
        self.assertIsNone(s.cancel(conn,"actor-a","foreign-watch"))
        self.assertEqual(conn.execute.call_count,2)
        self.assertIn("where actor=%s and id=%s for update",conn.execute.call_args.args[0])
        self.assertEqual(conn.execute.call_args.args[1],("actor-a","foreign-watch"))
    def test_restart_duplicate_has_no_transition(self):
        conn=Mock()
        brief=observation()
        conn.execute.return_value.fetchone.return_value={"evidence_id":brief["evidence"]["id"],"close_price":180}
        conn.execute.return_value.fetchall.return_value=[]
        with patch.object(s,"enabled",return_value=True):
            self.assertEqual(s.publish(conn,brief),0)
        self.assertEqual(conn.execute.call_count,4)

if __name__=="__main__":
    unittest.main()
