from datetime import UTC, datetime, timedelta
from decimal import Decimal
import json
from pathlib import Path
from unittest.mock import patch
import sys
import socket
import subprocess
from time import sleep
from tempfile import TemporaryDirectory
from threading import Event
import unittest
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
import pgserver
import psycopg
from psycopg.rows import dict_row

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT/"services"/package) for package in ("veto_research","helix_execution")]
from veto_research import api, copilot, db
from veto_research.ingest import record_decision, register_dataset
from veto_research.market import INTERVALS, canonical, digest, make_snapshot, normalize_klines, read_snapshot
from veto_research.objects import FilesystemObjects
from veto_research.study import Protocol, run_study, train_challenger
from veto_research.worker import work_once
from veto_research.review import score_shadow
from helix_execution import spot


def synthetic(count=750):
    import math
    start=1_735_689_600_000
    step=INTERVALS["4h"]
    result=[]
    for i in range(count):
        before=100+i*0.047+2*math.sin(i/9)+math.sin(i*0.9)
        close=100+(i+1)*0.047+2*math.sin((i+1)/9)+math.sin((i+1)*0.9)
        result.append([start+i*step,before,max(before,close)+1,min(before,close)-1,close,100,start+(i+1)*step-1])
    return result


def snapshot():
    return make_snapshot(symbol="BTCUSDT",market="spot",interval="4h",klines=synthetic(),funding=[],
                         sources=[{"kind":"test_fixture"}])


class ResearchArithmetic(unittest.TestCase):
    def test_spot_gates_reject_nonfinite_prices_and_invalid_bar_close(self):
        close = 600 * spot.BAR_MS
        rows = [[i*spot.BAR_MS, 0, 0, 0, str(100+i/10), 0, (i+1)*spot.BAR_MS-1]
                for i in range(559, 600)]
        account = {"strategy_version":spot.STRATEGY,"symbol":"BTCUSDT","spread_limit_bps":Decimal("15"),
                   "price_tick":Decimal("0.01"),"quantity":Decimal("0.1"),"max_order_usd":Decimal("100")}
        quote = {"bidPrice":"159.90","askPrice":"160"}
        quoted_at = int(datetime.now(UTC).timestamp()*1000)
        self.assertIsNotNone(spot.gates(account,rows,quote,close,quoted_at)[1])
        rows[1][4] = "Infinity"
        self.assertEqual(spot.gates(account,rows,quote,close,quoted_at),("MARKET_PRICE_INVALID",None))
        rows[1][6] -= 1
        self.assertEqual(spot.gates(account,rows,quote,close,quoted_at),("MARKET_OBSERVATION_STALE_OR_GAPPED",None))

    def test_spot_samples_exchange_time_before_fetching_bars(self):
        calls=[]
        close = 600 * spot.BAR_MS
        def exchange(request):
            calls.append(request.url.path)
            if request.url.path == "/api/v3/time":
                return httpx.Response(200,json={"serverTime":close-1})
            return httpx.Response(200,json=[[close-spot.BAR_MS,0,0,0,"160",0,close-1]])
        with httpx.Client(transport=httpx.MockTransport(exchange)) as client:
            spot.tick_symbol(client,"","",False,"BTCUSDT",None)
        self.assertEqual(calls,["/api/v3/time","/api/v3/klines"])

    def test_shadow_poller_uses_a_read_only_gateway_request(self):
        stop = Event()
        calls = []

        def gateway(request):
            calls.append((request.method, request.url.path, request.content))
            stop.set()
            return httpx.Response(200, json={"ok": True, "state": "READ_ONLY_READY"})

        client = httpx.Client(transport=httpx.MockTransport(gateway))
        with patch.object(spot.httpx, "Client", return_value=client):
            spot.run_futures_poller("https://example.test", "a" * 64, stop, inspect=True)
        self.assertEqual(calls, [("GET", "/api/charts-perpetual-worker", b"")])

    def test_spot_dispatch_requires_recovery_enabled(self):
        with patch.dict("os.environ",{"VETO_HELIX_LIVE_DISPATCH_ALLOWED":"true","VETO_HELIX_RECOVERY_ENABLED":"false"}):
            with self.assertRaisesRegex(RuntimeError,"requires reconciliation"):
                spot.main()

    def test_normalize_spot_microseconds_and_reject_gaps(self):
        rows=synthetic(4)
        normalized=normalize_klines(rows,"4h")
        micro=[[r[0]*1000,*r[1:6],(r[6]+1)*1000-1] for r in rows]
        self.assertEqual(normalize_klines(micro,"4h"),normalized)
        with self.assertRaisesRegex(ValueError,"gaps"):
            normalize_klines([rows[0],rows[2]],"4h")

    def test_perpetual_funding_fails_closed(self):
        with self.assertRaisesRegex(ValueError,"funding coverage"):
            make_snapshot(symbol="BTCUSDT", market="usdm", interval="4h", klines=synthetic(6), funding=[],
                          sources=[{"kind":"fixture"}], funding_step_ms=28_800_000)

    def test_parquet_study_reproduces_and_challenger_is_causal(self):
        manifest,files=snapshot()
        self.assertEqual(manifest, snapshot()[0])
        self.assertEqual({k:digest(v) for k,v in files.items()},manifest["objects"])
        bars,funding=read_snapshot(files)
        report=run_study(bars,funding)
        self.assertEqual(report,run_study(bars,funding))
        self.assertEqual(sum(x["kind"]=="holdout" for x in report["windows"]),1)
        self.assertTrue(all(x["signal_ms"]<x["matures_ms"] for x in report["opportunities"]))
        model=train_challenger(bars,funding)
        self.assertEqual(model["state"],"CANDIDATE")
        self.assertLess(model["evaluation"]["train_stop_ms"],model["evaluation"]["holdout_start_ms"])
        with self.assertRaisesRegex(ValueError,"overlaps"):
            score_shadow(model,manifest,manifest,bars,funding,Protocol())

    def test_tampered_object_is_quarantined(self):
        with TemporaryDirectory() as tmp:
            objects=FilesystemObjects(tmp)
            key=objects.put(b"immutable")
            Path(tmp,key).write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError,"checksum"):
                objects.get(key)


class CopilotProvider(unittest.TestCase):
    def test_one_tool_then_a_grounded_answer(self):
        calls=[]
        def fixture(request):
            payload=json.loads(request.content)
            calls.append(payload)
            if len(calls)==1:
                return httpx.Response(200,json={"output":[{"type":"function_call","name":"decision_memory",
                                                            "call_id":"ca1","arguments":"{}"}]})
            return httpx.Response(200,json={"output":[{"type":"message","content":[{"type":"output_text","text":"WAIT · VOLATILITY_GUARD"}]}]})
        with httpx.Client(transport=httpx.MockTransport(fixture)) as client:
            result=copilot.answer_copilot(client,"test-only","Why did the decision wait?",{"symbol":"BTCUSDT"},
                                          lambda key:{"state":"OBSERVED","reason":"VOLATILITY_GUARD","evidence_hash":"a"*64})
        self.assertEqual(result["evidence"][0]["tool"],"decision_memory")
        self.assertFalse(calls[0]["store"])
        self.assertEqual(calls[0]["tool_choice"],"required")
        self.assertEqual(calls[1]["input"][-1]["call_id"],"ca1")

    def test_unapproved_tool_fails_closed(self):
        def fixture(_):
            return httpx.Response(200,json={"output":[{"type":"function_call","name":"send_order",
                                                        "call_id":"ca1","arguments":"{}"}]})
        with httpx.Client(transport=httpx.MockTransport(fixture)) as client:
            with self.assertRaisesRegex(ValueError,"unsupported"):
                copilot.answer_copilot(client,"test-only","Can I submit an order?",{},lambda _:self.fail("unauthorized"))


class DatabaseIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=TemporaryDirectory()
        path=Path(cls.tmp.name,"db")
        binaries=Path(pgserver.__file__).parent/"pginstall/bin"
        cls.binaries=binaries
        subprocess.run([str(binaries/"initdb"),"-D",str(path),"-A","trust","--no-locale","--encoding=UTF8","-U","postgres"],
                       check=True,capture_output=True)
        with socket.socket() as local:
            local.bind(("127.0.0.1",0))
            port=local.getsockname()[1]
        cls.uri=f"postgresql://postgres@127.0.0.1:{port}/postgres"
        cls.server=subprocess.Popen([str(binaries/"postgres"),"-D",str(path),"-h","127.0.0.1",
                                     "-k","","-p",str(port)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.addClassCleanup(cls.stop_postgres)
        for _ in range(80):
            try:
                with cls.connect(): pass
                break
            except psycopg.OperationalError:
                sleep(0.05)
        else:
            raise RuntimeError("temporary PostgreSQL did not start")
        with cls.connect() as conn:
            conn.execute((ROOT/"services/veto_research/migrations/001_genesis.sql").read_text())
            conn.execute((ROOT/"services/helix_execution/migrations/001_spot_worker.sql").read_text())
            conn.execute((ROOT/"services/helix_execution/migrations/002_spot_reconciliation_queue.sql").read_text())

    @classmethod
    def stop_postgres(cls):
        cls.server.terminate()
        cls.server.wait(timeout=8)

    @classmethod
    def connect(cls):
        return psycopg.connect(cls.uri,row_factory=dict_row)

    @classmethod
    def role(cls,name):
        conn=cls.connect()
        conn.execute("set role "+name)
        return conn

    def test_end_to_end_job_scope_lease_and_evidence(self):
        a,b=uuid4(),uuid4()
        manifest,files=snapshot()
        with TemporaryDirectory() as tmp:
            objects=FilesystemObjects(tmp)
            with self.role("veto_research_worker") as conn:
                register_dataset(conn,objects,manifest,files)
            actor_conn=lambda:self.role("veto_research_api")
            worker_conn=lambda:self.role("veto_research_worker")
            key=str(uuid4())
            spec={"hypothesis":"Volatility gate improves net returns","protocol":{}}
            with db.session(a,actor_conn) as conn:
                first=db.request_job(conn,a,manifest["id"],"wait_study",key,spec,"helix-wait-paired-v1")
                again=db.request_job(conn,a,manifest["id"],"wait_study",key,spec,"helix-wait-paired-v1")
                self.assertEqual(first["id"],again["id"])
                with self.assertRaises(ValueError):
                    db.request_job(conn,a,manifest["id"],"outcome_challenger",key,spec,"veto-ridge-outcome-v1")
            with db.session(b,actor_conn) as conn:
                self.assertEqual(conn.execute("select count(*) as n from genesis.research_jobs").fetchone()["n"],0)
            self.assertTrue(work_once(objects,"1"*40,worker_conn))
            with db.session(a,actor_conn) as conn:
                row=conn.execute("select status,evidence from genesis.research_jobs where id=%s",(first["id"],)).fetchone()
            self.assertEqual(row["status"],"complete")
            payload=json.loads(objects.get(row["evidence"]["passport_hash"]))
            self.assertEqual(payload["source_commit"],"1"*40)
            self.assertEqual(payload["dataset_id"],manifest["id"])
            self.assertTrue(objects.get(payload["artifact_hash"]))

    def test_private_api_requires_machine_and_actor_and_job_confirmation(self):
        owner, other=uuid4(),uuid4()
        manifest,files=snapshot()
        auth="local-fixture-"+("x"*48)
        with TemporaryDirectory() as tmp, patch.dict("os.environ",{"VETO_RESEARCH_GATEWAY_TOKEN":auth}):
            with self.role("veto_research_worker") as conn:
                register_dataset(conn,FilesystemObjects(tmp),manifest,files)
            real_session=db.session
            session=lambda actor=None:real_session(actor,lambda:self.role("veto_research_api"))
            with patch.object(db,"session",session), TestClient(api.app) as client:
                self.assertEqual(client.get("/v1/workspace").status_code,404)
                headers={"Authorization":"Bearer "+auth,"X-Veto-Actor":str(owner)}
                data={"dataset_id":manifest["id"],"kind":"wait_study","request_key":str(uuid4()),
                      "hypothesis":"The fixed volatility rule can reduce loss"}
                self.assertEqual(client.post("/v1/research/jobs",json=data,headers=headers).status_code,422)
                result=client.post("/v1/research/jobs",json={**data,"confirmed":True},headers=headers)
                self.assertEqual(result.status_code,202)
                self.assertEqual(client.get("/v1/workspace",headers=headers).json()["jobs"][0]["id"],result.json()["id"])
                denied={**headers,"X-Veto-Actor":str(other)}
                self.assertEqual(client.get("/v1/workspace",headers=denied).json()["jobs"],[])

    def test_decision_memory_scoped_to_actor(self):
        a,b=uuid4(),uuid4()
        now=datetime.now(UTC)-timedelta(minutes=2)
        one={"actor":str(a),"source_id":"verified","observed_at":now.isoformat(),
             "available_at":now.isoformat(),"symbol":"BTCUSDT","interval":"4h",
             "mode":"paper","verdict":"WAIT","reason_code":"VOLATILITY_GUARD","regime":"RISK_HIGH","evidence_hash":"a"*64}
        with self.role("veto_research_worker") as conn:
            record_decision(conn,one)
            record_decision(conn,one)
            with self.assertRaisesRegex(ValueError,"conflicts"):
                record_decision(conn,{**one,"reason_code":"OTHER_RISK"})
        for actor,expected in [(a,"OBSERVED"),(b,"NO_MATCHING_RECEIPTS")]:
            with db.session(actor,lambda:self.role("veto_research_api")) as conn:
                self.assertEqual(copilot.tool_result(conn,"decision_memory",one)["state"],expected)

    def test_research_database_restore_preserves_manifest(self):
        manifest,binaries=snapshot()
        with TemporaryDirectory() as tmp:
            objects=FilesystemObjects(tmp)
            with self.role("veto_research_worker") as conn:
                register_dataset(conn,objects,manifest,binaries)
            restored_name="restored_"+uuid4().hex[:12]
            backup=Path(tmp,"genesis.dump")
            subprocess.run([str(self.binaries/"pg_dump"),"--format=custom","--schema=genesis",
                            "--file",str(backup),self.uri],check=True,capture_output=True)
            subprocess.run([str(self.binaries/"createdb"),"--maintenance-db",self.uri,restored_name],
                           check=True,capture_output=True)
            restored_uri=self.uri.rsplit("/",1)[0]+"/"+restored_name
            subprocess.run([str(self.binaries/"pg_restore"),"--dbname",restored_uri,
                           "--exit-on-error",str(backup)],check=True,capture_output=True)
            with psycopg.connect(restored_uri,row_factory=dict_row) as conn:
                row=conn.execute("select manifest from genesis.datasets where id=%s",(manifest["id"],)).fetchone()
            self.assertEqual(row["manifest"],manifest)
            self.assertTrue(objects.get(manifest["objects"]["bars"]))

    def test_helix_shadow_and_ambiguous_dispatch_blocks_duplicate(self):
        acct=uuid4()
        now=datetime.now(UTC)
        with self.connect() as conn:
            m=conn.execute("""
                insert into helix_execution.spot_mandates values(%s,'BTCUSDT',%s,%s,'active',%s,%s,
                  0.00001000,0.01000000,100.00,15.00) returning *
            """,(acct,spot.STRATEGY,"c"*64,now-timedelta(minutes=1),now+timedelta(hours=1))).fetchone()
        order={"symbol":"BTCUSDT","side":"BUY","quantity":"0.00001000","limitPrice":"88000.00",
               "observedAt":int(now.timestamp()*1000)}
        role=lambda:self.role("veto_helix_worker")
        with role() as conn:
            shadow=spot.persist_decision(conn,m,1,"READY",order,False)
        self.assertEqual(shadow["disposition"],"observed")
        with role() as conn:
            claim=spot.persist_decision(conn,m,2,"READY",order,True)
        self.assertEqual(claim["disposition"],"dispatch_claimed")
        with role() as conn:
            self.assertIsNone(spot.persist_decision(conn,m,3,"READY",order,True))
        attempts=[]
        def fixture(request):
            attempts.append(json.loads(request.content))
            return httpx.Response(202,json={"ok":False,"code":"SUBMISSION_UNKNOWN_RECONCILE_FIRST"})
        with httpx.Client(transport=httpx.MockTransport(fixture)) as client:
            self.assertFalse(spot.submit(client,"https://example.invalid","fixture",m,claim,order,role))
        self.assertEqual(len(attempts),1)
        with role() as conn:
            self.assertIsNone(spot.persist_decision(conn,m,4,"READY",order,True))
            self.assertEqual(conn.execute("select disposition from helix_execution.spot_decisions where id=%s",(claim["id"],)).fetchone()["disposition"],"reconcile")
        with self.assertRaises(psycopg.errors.InsufficientPrivilege):
            with role() as conn:
                conn.execute("update helix_execution.spot_mandates set state='halted' where account_id=%s",(acct,))
        with self.connect() as conn:
            conn.execute("update helix_execution.spot_decisions set observed_at=clock_timestamp()-interval '80 seconds' where id=%s",(claim["id"],))
        def observed(request):
            self.assertEqual(request.url.params.get("reconcile"),"1")
            self.assertEqual(json.loads(request.content)["decisionId"],str(claim["id"]))
            return httpx.Response(200,json={"ok":True,"terminal":True,"state":"PARTIALLY_FILLED_CANCELLED"})
        with httpx.Client(transport=httpx.MockTransport(observed)) as client:
            spot.reconcile_pending(client,"https://example.invalid","fixture",role)
        with role() as conn:
            result=conn.execute("select disposition,result_code from helix_execution.spot_decisions where id=%s",(claim["id"],)).fetchone()
            self.assertEqual(tuple(result.values()),("known","RECONCILED_PARTIALLY_FILLED_CANCELLED"))

    def test_helix_recovery_leases_are_fair_and_survive_restart(self):
        account=uuid4()
        with self.connect() as conn:
            conn.execute("""
                insert into helix_execution.spot_mandates values(%s,'BTCUSDT',%s,%s,'shadow',null,
                    clock_timestamp()+interval '1 hour',0.01,0.01,100,15)
            """,(account,spot.STRATEGY,"a"*64))
            rows=conn.execute("""
                insert into helix_execution.spot_decisions
                 (account_id,available_bar_ms,observed_at,strategy_version,release_evidence,
                  verdict,reason,disposition,order_spec)
                select %s,g,clock_timestamp()-interval '120 seconds'+g*interval '1 second',
                       %s,%s,'CANDIDATE','TEST','reconcile','{"observedAt":1234}'
                from generate_series(1,26) g returning id,available_bar_ms
            """,(account,spot.STRATEGY,"a"*64)).fetchall()
        rows.sort(key=lambda row:row["available_bar_ms"])
        expected_ids=[str(row["id"]) for row in rows]
        role=lambda:self.role("veto_helix_worker")
        claim_sql="select * from helix_execution.claim_spot_reconciliation()"
        with role() as first, role() as second:
            self.assertEqual(str(first.execute(claim_sql).fetchone()["id"]),expected_ids[0])
            self.assertEqual(str(second.execute(claim_sql).fetchone()["id"]),expected_ids[1])
        requests=[]
        def exchange(request):
            body=json.loads(request.content)
            self.assertEqual(body["observedAt"],1234)
            requests.append(body["decisionId"])
            if requests[-1]==expected_ids[-1]:
                return httpx.Response(200,json={"ok":True,"terminal":True,"state":"REJECTED",
                                                "source":"NEVER_RESERVED_LOCALLY"})
            return httpx.Response(409,json={"ok":False})
        with httpx.Client(transport=httpx.MockTransport(exchange)) as client:
            self.assertEqual(spot.reconcile_pending(client,"https://example.invalid","fixture",role),1)
            self.assertEqual(spot.reconcile_pending(client,"https://example.invalid","fixture",role),0)
        self.assertEqual(requests,expected_ids[2:])
        with self.connect() as conn:
            self.assertEqual(conn.execute("select result_code from helix_execution.spot_decisions where id=%s",
                                          (rows[-1]["id"],)).fetchone()["result_code"],"RECONCILED_NEVER_RESERVED")
            conn.execute("update helix_execution.spot_decisions set reconcile_after=now() where id=%s",(rows[0]["id"],))
        with role() as conn:
            self.assertEqual(str(conn.execute(claim_sql).fetchone()["id"]),expected_ids[0])

    def test_helix_worker_stop_releases_local_claim_without_http(self):
        account=uuid4()
        now=datetime.now(UTC)
        with self.connect() as conn:
            mandate=conn.execute("""
                insert into helix_execution.spot_mandates values(%s,'BTCUSDT',%s,%s,'active',%s,%s,
                    0.00001,0.01,100,15) returning *
            """,(account,spot.STRATEGY,"b"*64,now,now+timedelta(hours=1))).fetchone()
        order={"observedAt":int(now.timestamp()*1000)}
        role=lambda:self.role("veto_helix_worker")
        with role() as conn:
            claim=spot.persist_decision(conn,mandate,1,"READY",order,True)
        stop=Event()
        stop.set()
        with httpx.Client(transport=httpx.MockTransport(lambda _:self.fail("unexpected HTTP"))) as client:
            self.assertFalse(spot.submit(client,"https://example.invalid","fixture",mandate,claim,order,role,stop))
        with role() as conn:
            row=conn.execute("select disposition,result_code from helix_execution.spot_decisions where id=%s",
                             (claim["id"],)).fetchone()
            self.assertEqual(tuple(row.values()),("known","WORKER_STOPPED_BEFORE_TRANSMISSION"))

    def test_helix_market_failure_does_not_cap_other_symbol_at_fifty_accounts(self):
        with self.connect() as conn:
            mandates=conn.execute("""
                insert into helix_execution.spot_mandates
                select gen_random_uuid(),case when g=1 then 'BTCUSDT' else 'ETHUSDT' end,
                       %s,%s,'shadow',null,clock_timestamp()+interval '1 hour',0.01,0.01,100,15
                from generate_series(1,56) g returning account_id,symbol
            """,(spot.STRATEGY,"e"*64)).fetchall()
        close = 600 * spot.BAR_MS
        bars = [[i*spot.BAR_MS,0,0,0,"100",0,(i+1)*spot.BAR_MS-1] for i in range(559,600)]
        received=[]
        def exchange(request):
            symbol=request.url.params.get("symbol")
            self.assertEqual(request.method,"GET")
            if request.url.path=="/api/v3/time":
                return httpx.Response(200,json={"serverTime":close})
            if request.url.path=="/api/v3/klines":
                return httpx.Response(451 if symbol=="BTCUSDT" else 200,json=bars)
            received.append(symbol)
            return httpx.Response(200,json={"symbol":symbol,"bidPrice":"99.95","askPrice":"100"})
        with patch.object(spot,"connect",lambda:self.role("veto_helix_worker")):
            with httpx.Client(transport=httpx.MockTransport(exchange)) as client:
                spot.tick(client,"","",False)
                spot.tick(client,"","",False)
        with self.connect() as conn:
            decisions=conn.execute("""
                select account_id,disposition,reason from helix_execution.spot_decisions
                 where account_id=any(%s) and available_bar_ms=%s
            """,([m["account_id"] for m in mandates],close)).fetchall()
        self.assertEqual({d["account_id"] for d in decisions},{m["account_id"] for m in mandates if m["symbol"]=="ETHUSDT"})
        self.assertTrue(all(d["disposition"]=="observed" and d["reason"]=="TREND_NOT_CONFIRMED" for d in decisions))
        self.assertEqual(received,["ETHUSDT"])
