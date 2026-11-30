import unittest
from uuid import UUID
from veto_research.council_memory import reserve, finish, history, read, report_digest, compare_reports, compare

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
    def test_unsafe_report_and_missing_run(self):
        conn=Conn()
        with self.assertRaises(ValueError): finish(conn, ACTOR, KEY, {**REPORT,"authorizes_trade":True})
        self.assertEqual(conn.calls, [])
        self.assertIsNone(read(conn, ACTOR, RUN))
        conn.row=[]
        self.assertEqual(history(conn, ACTOR), [])
        self.assertEqual(conn.calls[-1][1], (ACTOR,))

    def test_comparison_changes_and_clock_order(self):
        before = {**REPORT, "finished_at":"2026-11-29T10:00:00+00:00", "evidence_hash":"a"*64,
            "observations":[{"id":"MACRO","status":"OBSERVED","source":"WDI","sourceUrl":"https://data.worldbank.org/indicator/x","unit":"%","detail":"USA","period":"2025","value":2.0}]}
        after = {**before, "run_id":"44444444-4444-4444-8444-444444444444", "started_at":"2026-11-30T10:00:00+00:00","finished_at":"2026-11-30T10:01:00+00:00","evidence_hash":"b"*64,
            "observations":[{**before["observations"][0],"value":2.5}]}
        result=compare_reports(before,after)
        self.assertEqual(result["rows"][0]["state"],"SAME_PERIOD_VALUE_CHANGED")
        self.assertEqual(result["rows"][0]["delta"],0.5)
        self.assertFalse(result["same_evidence_hash"])
        self.assertEqual(result["decision"],"WAIT")
        self.assertFalse(result["authorizes_trade"])
        for field,value,state in [("detail","CHN","INCOMPARABLE"),("period","2024","OLDER_PERIOD_RETURNED"),("status","UNAVAILABLE","UNAVAILABLE")]:
            changed={**after,"observations":[{**after["observations"][0],field:value}]}
            row=compare_reports(before,changed)["rows"][0]
            self.assertEqual(row["state"],state)
            self.assertIsNone(row["delta"])
        with self.assertRaises(ValueError):
            compare_reports(before,{**after,"started_at":"2026-11-28T10:00:00+00:00"})

    def test_archive_read_rejects_wrong_identity_even_with_valid_hash(self):
        report={**REPORT,"run_id":"44444444-4444-4444-8444-444444444444"}
        conn=Conn({"report":report,"report_hash":report_digest(report)[0]})
        with self.assertRaises(ValueError):
            read(conn,ACTOR,RUN)

    def test_archive_comparison_does_not_cross_scopes(self):
        other="44444444-4444-4444-8444-444444444444"
        first=REPORT
        second={**REPORT,"run_id":other}
        class ScopedConn(Conn):
            def execute(self,sql,params):
                self.calls.append((sql,params))
                if "scope_hash from" in sql:
                    return Result([{"run_id":RUN,"scope_hash":"a"*64},{"run_id":other,"scope_hash":"b"*64}])
                report=first if str(params[1])==RUN else second
                return Result({"report":report,"report_hash":report_digest(report)[0]})
        conn=ScopedConn()
        with self.assertRaisesRegex(ValueError,"INCOMPARABLE_SCOPE"):
            compare(conn,ACTOR,RUN,other)
        self.assertTrue(all(params[0]==ACTOR for _,params in conn.calls))
