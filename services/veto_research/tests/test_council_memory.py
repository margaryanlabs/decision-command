import unittest
from uuid import UUID
from veto_research.council_memory import reserve, finish, history, read, report_digest, recover

ACTOR = UUID("11111111-1111-4111-8111-111111111111")
KEY = UUID("22222222-2222-4222-8222-222222222222")
RUN = "33333333-3333-4333-8333-333333333333"
REPORT = {"run_id": RUN, "decision": "WAIT", "authorizes_trade": False, "status": "COMPLETED"}

class Result:
    def __init__(self, value): self.value = value
    def fetchone(self): return self.value
    def fetchall(self): return self.value

class Conn:
    def __init__(self, row=None): self.row, self.calls = row, []
    def execute(self, sql, params):
        self.calls.append((sql, params))
        return Result(self.row)

class MemoryTest(unittest.TestCase):
    def test_reservation_budget(self):
        conn, calls = Conn(), []
        def quota(*args): calls.append(args); return True
        self.assertEqual(reserve(conn, ACTOR, KEY, "a"*64, 3, quota), ("RESERVED", None))
        self.assertEqual(len(calls), 3)
        self.assertEqual(conn.calls[-1][1], (ACTOR, KEY, "a"*64))
    def test_replay_does_not_spend(self):
        conn = Conn({"scope_hash":"a"*64,"status":"finished","report":REPORT})
        self.assertEqual(reserve(conn, ACTOR, KEY, "a"*64, 3, lambda *_: self.fail()), ("REPLAY", REPORT))
        with self.assertRaises(ValueError): reserve(conn, ACTOR, KEY, "b"*64, 3, lambda *_: self.fail())
        conn.row["status"]="pending"
        self.assertEqual(reserve(conn, ACTOR, KEY, "a"*64, 3, lambda *_: self.fail()), ("PENDING", None))
    def test_quota_rejection_does_not_insert(self):
        conn = Conn()
        with self.assertRaises(OverflowError): reserve(conn, ACTOR, KEY, "a"*64, 3, lambda *_: False)
        self.assertFalse(any("insert into" in sql for sql,_ in conn.calls))
    def test_finish_and_verify_integrity(self):
        conn = Conn({"run_id":RUN})
        digest = finish(conn, ACTOR, KEY, REPORT)
        self.assertEqual(digest, report_digest(REPORT)[0])
        self.assertEqual(conn.calls[-1][1][-2:], (ACTOR, KEY))
        conn.row={"report":REPORT,"report_hash":digest}
        self.assertEqual(read(conn, ACTOR, RUN), REPORT)
        conn.row["report_hash"]="f"*64
        with self.assertRaises(ValueError): read(conn, ACTOR, RUN)
    def test_recover_pending_stale_missing_without_writes(self):
        for row, status in ((None, "NOT_FOUND"),
                            ({"status":"pending","expired":False}, "PENDING"),
                            ({"status":"pending","expired":True}, "STALE")):
            conn = Conn(row)
            self.assertEqual(recover(conn, ACTOR, KEY), {"recovery_status":status})
            self.assertEqual(len(conn.calls), 1)
            self.assertEqual(conn.calls[0][1], (ACTOR, KEY))
            self.assertTrue(conn.calls[0][0].startswith("select "))

    def test_recover_saved_verifies_integrity(self):
        conn = Conn({"status":"finished","report":REPORT,"report_hash":report_digest(REPORT)[0]})
        self.assertEqual(recover(conn, ACTOR, KEY), {"recovery_status":"SAVED","report":{**REPORT,"archive_status":"SAVED"}})
        conn.row["report_hash"] = "f"*64
        with self.assertRaises(ValueError):
            recover(conn, ACTOR, KEY)

    def test_unsafe_report_and_missing_run(self):
        conn=Conn()
        with self.assertRaises(ValueError): finish(conn, ACTOR, KEY, {**REPORT,"authorizes_trade":True})
        self.assertEqual(conn.calls, [])
        self.assertIsNone(read(conn, ACTOR, RUN))
        conn.row=[]
        self.assertEqual(history(conn, ACTOR), [])
        self.assertEqual(conn.calls[-1][1], (ACTOR,))
