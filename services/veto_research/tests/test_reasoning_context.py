from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime, UTC
from decimal import Decimal
import json
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import UUID

import duckdb
from fastapi.testclient import TestClient

from test_market_brief import BASE, fixture as market_fixture
from veto_research import contextual_agent, cross_market_context, market_brief
from veto_research.market import canonical
from veto_research.objects import FilesystemObjects
from veto_research.reasoning_context import inventory, STEP

END=1800000000000//STEP*STEP
NOW=END+1000
SCOPE={'instrument':'BTCUSDT'}
R={'as_of_ms':NOW,'observed_ms':END,'scope':SCOPE}


def fixture():
    macro={'source':'ecb_fx','quality':'VALIDATED_SOURCE_SCHEMA','evidence_id':'a'*64,'captured_ms':END,'available_at_ms':END,'observation_period':datetime.fromtimestamp(END/1000,UTC).date().isoformat()}
    peer={'left':'BTCUSDT','right':'ETHUSDT','left_evidence_id':'b'*64,'right_evidence_id':'c'*64,'left_available_ms':END+1,'right_available_ms':END+2,'windows':[{'hours':h,'samples':h,'start_ms':END-h*STEP,'end_ms':END,'correlation':.7,'relative_return_pp':2,'left_return_pct':3,'right_return_pct':1,'direction_agreement':.5} for h in (24,48)]}
    return {'evidence':{'ingestion_time_ms':END+100},'global_context':{'version':'global-context-v1','as_of_ms':END+100,'causal_attribution':False,'facts':{'ecb_fx':macro}},'cross_market_context':{'version':'cross-market-v1','anchor':'BTCUSDT','observed_ms':END,'as_of_ms':NOW,'venue':'binance_us','market_type':'spot','quote':'USDT','timeframe':'1h','decision':'WAIT','causal_attribution':False,'used_for_hypothesis':False,'grants_execution_authority':False,'pairs':[peer],'status':'PARTIAL','missing':{'SOLUSDT':'NO_SYNCHRONIZED_EVIDENCE'}}}

class InventoryTests(unittest.TestCase):
    def test_both_contexts(self):
        rows=inventory(fixture(),R);self.assertEqual([r['kind'] for r in rows],['MACRO','CROSS_MARKET']);self.assertEqual(rows[1]['correlation_24h'],.7)
    def test_missing(self):
        self.assertEqual(inventory({},R),[])
    def test_macro_stale_or_future(self):
        for t in (END-3*86400000,NOW+1):
            b=fixture();b['global_context']['facts']['ecb_fx'].update(captured_ms=t,available_at_ms=t)
            self.assertEqual([r['kind'] for r in inventory(b,R)],['CROSS_MARKET'])
    def test_cross_scope_or_time(self):
        for changes in ({'anchor':'SOLUSDT'},{'as_of_ms':NOW+1},{'grants_execution_authority':True}):
            b=fixture();b['cross_market_context'].update(changes);self.assertEqual([r['kind'] for r in inventory(b,R)],['MACRO'])
    def test_null_correlation_and_invalid(self):
        b=fixture();w=b['cross_market_context']['pairs'][0]['windows'][0];w['correlation']=None
        self.assertIsNone(inventory(b,R)[1]['correlation_24h']);w['correlation']=2;self.assertEqual(len(inventory(b,R)),1)
    def test_duplicate_peer(self):
        b=fixture();pairs=b['cross_market_context']['pairs'];pairs.append(pairs[0]);self.assertEqual(len(inventory(b,R)),1)



class Core04AdmissionTests(unittest.TestCase):
    def fixture(self):
        from copy import deepcopy
        cross=deepcopy(fixture()["cross_market_context"])
        reasoning={**R,"evidence_id":"b"*64}
        return cross,reasoning

    def test_bound_context_and_bilingual_render(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        rows=admit_cross_market(cross,r,END+1)
        self.assertEqual(len(rows),1)
        for ru in (False,True):
            text=" ".join(render_cross_market({**r,"supplemental_context":rows},ru))
            self.assertIn("ETHUSDT",text)
            self.assertIn("["+r["evidence_id"]+"]",text)
            self.assertIn("["+"c"*64+"]",text)
            self.assertIn("+0.700",text)
        self.assertEqual(admit_cross_market(cross,r,END+2),[])

    def test_mismatched_anchor_and_future_cutoff(self):
        from veto_research.reasoning_context import admit_cross_market
        for field,value in (("left_evidence_id","d"*64),("left_available_ms",END+2),
                            ("right_available_ms",NOW+1),("right","BTCUSDT")):
            cross,r=self.fixture()
            cross["pairs"][0][field]=value
            self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture()
        cross["as_of_ms"]=NOW-1
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_bound_context_checks_anchor_return_magnitude(self):
        from veto_research.reasoning_context import admit_cross_market
        cross, reasoning = self.fixture()
        reasoning["facts"] = {"direction_24h": "UP"}
        self.assertEqual(len(admit_cross_market(cross, reasoning, END+1, anchor_return_pct=3)), 1)
        self.assertEqual(admit_cross_market(cross, reasoning, END+1, anchor_return_pct=2), [])

    def test_undefined_correlation_is_not_zero(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        cross["pairs"][0]["windows"][0]["correlation"]=None
        rows=admit_cross_market(cross,r,END+1)
        self.assertIn("undefined",render_cross_market({**r,"supplemental_context":rows})[0])

    def test_duplicate_and_bad_render_rejected(self):
        from veto_research.reasoning_context import admit_cross_market,render_cross_market
        cross,r=self.fixture()
        rows=admit_cross_market(cross,r,END+1)
        cross["pairs"].append(cross["pairs"][0])
        self.assertEqual(admit_cross_market(cross,r,END+1),[])
        rows[0]["anchor_evidence_id"]="f"*64
        with self.assertRaises(ValueError):
            render_cross_market({**r,"supplemental_context":rows})
        self.assertIn("unavailable",render_cross_market({**r,"supplemental_context":[]})[0])

    def test_both_windows_and_exact_relative_return(self):
        from veto_research.reasoning_context import admit_cross_market
        for h in (0,1):
            for field,value in (("samples",23),("end_ms",END+STEP),("left_return_pct",4),
                                ("direction_agreement",.123),("correlation",1.1)):
                cross,r=self.fixture()
                cross["pairs"][0]["windows"][h][field]=value
                self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture()
        cross["pairs"][0]["windows"][1]=cross["pairs"][0]["windows"][0]
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_duplicate_receipt_and_inconsistent_anchor(self):
        from copy import deepcopy
        from veto_research.reasoning_context import admit_cross_market
        cross,r=self.fixture()
        peer=deepcopy(cross["pairs"][0]);peer["right"]="SOLUSDT"
        cross["pairs"].append(peer);cross["status"]="READY";cross["missing"]={}
        self.assertEqual(admit_cross_market(cross,r,END+1),[])
        peer["right_evidence_id"]="d"*64
        self.assertEqual(len(admit_cross_market(cross,r,END+1)),2)
        peer["windows"][1].update(left_return_pct=4,relative_return_pp=3)
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

    def test_missing_status_and_direction_conflict(self):
        from veto_research.reasoning_context import admit_cross_market
        for changes in ({"status":"READY"},{"missing":{}},{"missing":{"SOLUSDT":"OTHER"}}):
            cross,r=self.fixture();cross.update(changes)
            self.assertEqual(admit_cross_market(cross,r,END+1),[])
        cross,r=self.fixture();r["facts"]={"direction_24h":"DOWN"}
        self.assertEqual(admit_cross_market(cross,r,END+1),[])

class SynchronizedArchiveTests(unittest.TestCase):
    def test_native_comparison_uses_exact_available_hour_and_archive_inputs(self):
        end = BASE + 80 * STEP
        cutoff = end + STEP + 1000
        scope = {"symbol": "BTCUSDT", "locale": "en", "interval": "1h", "mode": "research"}
        with duckdb.connect(":memory:") as database, TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            database.execute("create schema genesis")
            database.execute("""create table genesis.market_observations(
                symbol text, observed_ms bigint, state text, finished_at timestamptz,
                artifact_id text, evidence_id text, raw_sha256 text, primary key(symbol, observed_ms)
            )""")

            def record(symbol, hours, available, *, flat=False, scale=1):
                close_time = BASE + hours * STEP
                rows = market_fixture(hours)
                if flat or symbol == "ETHUSDT":
                    for index, row in enumerate(rows):
                        price = 400 if flat else 400 + index // 2 + (-3 if index % 3 == 0 else 3)
                        row[1:5] = [str(price), str(price + 1), str(price - 1), str(price)]
                if scale != 1:
                    for row in rows:
                        row[1:5] = [str(Decimal(value) * scale) for value in row[1:5]]
                raw = json.dumps(rows).encode()
                brief = market_brief.analyze(symbol, raw, close_time, close_time + 100)
                raw_sha256 = store.put(raw)
                database.execute(
                    """insert into genesis.market_observations
                        values (?, ?, 'complete', to_timestamp(?/1000.0), ?, ?, ?)""",
                    (symbol, close_time, available, store.put(canonical(brief)), brief["evidence"]["id"], raw_sha256),
                )
                return raw_sha256, [Decimal(row[4]) for row in rows]

            anchor_sha, btc = record("BTCUSDT", 80, end + 200)
            peer_sha, eth = record("ETHUSDT", 80, end + 300)
            record("ETHUSDT", 81, end + STEP + 400)
            record("SOLUSDT", 79, end - STEP + 200)
            record("SOLUSDT", 80, cutoff + 1)

            def execute(sql, params):
                result = database.execute(sql.replace("%s", "?"), params)
                names = [column[0] for column in result.description]
                row = result.fetchone()
                return SimpleNamespace(fetchone=lambda: dict(zip(names, row, strict=True)) if row else None)

            connection = SimpleNamespace(execute=execute)

            @contextmanager
            def session(actor):
                self.assertEqual(actor, "test-actor")
                yield connection

            with patch.dict("os.environ", {"VETO_CONTINUOUS_MARKET_ENABLED": "true",
                                           "VETO_MARKET_BRIEF_SOURCE_APPROVED": "true"}):
                cross = cross_market_context.configured(
                    session, "test-actor", "BTCUSDT", end, cutoff, store_factory=lambda: store,
                )

            self.assertEqual(cross["status"], "PARTIAL")
            self.assertEqual(cross["missing"], {"SOLUSDT": "NO_SYNCHRONIZED_EVIDENCE"})
            self.assertEqual(contextual_agent.observation_index(connection, "ETHUSDT", cutoff)["observed_ms"], end + STEP)
            observation = contextual_agent.read_observation(connection, "BTCUSDT", cutoff, store)

            def native_reply(context):
                reply = contextual_agent.answer(
                    "Compare cross-market correlation", scope,
                    lambda tool: contextual_agent.project(tool, observation, cutoff, store, cross_context=context),
                    as_of_ms=cutoff,
                )
                challenge = next(item["payload"] for item in reply["evidence"] if item["tool"] == "challenge")
                self.assertFalse(reply["grants_execution_authority"])
                return challenge["reasoning"]

            reasoning = native_reply(cross)
            [comparison] = reasoning["supplemental_context"]
            receipt = comparison["calculation_evidence"]
            self.assertEqual(comparison["source"], "ETHUSDT")
            self.assertEqual(receipt["correlation_method"], "PEARSON_HOURLY_LOG_RETURNS")
            self.assertEqual((receipt["anchor_raw_sha256"], receipt["peer_raw_sha256"]), (anchor_sha, peer_sha))
            self.assertEqual((receipt["anchor_available_ms"], receipt["peer_available_ms"]), (end + 200, end + 300))
            for window, hours in zip(receipt["windows"], (24, 48), strict=True):
                with self.subTest(hours=hours):
                    self.assertEqual((window["samples"], window["start_ms"], window["end_ms"]),
                                     (hours, end - hours * STEP, end))
                    series = [closes[-hours - 1:] for closes in (btc, eth)]
                    returns = [(prices[-1] / prices[0] - 1) * 100 for prices in series]
                    log_returns = [[(b / a).ln() for a, b in zip(prices, prices[1:])] for prices in series]
                    centered = [[value - sum(values) / hours for value in values] for values in log_returns]
                    left, right = centered
                    pearson = sum(a * b for a, b in zip(left, right, strict=True)) / (
                        sum(a * a for a in left) * sum(b * b for b in right)
                    ).sqrt()
                    self.assertAlmostEqual(window["correlation"], float(pearson), delta=1e-10)
                    self.assertAlmostEqual(window["left_return_pct"], float(returns[0]), places=12)
                    self.assertAlmostEqual(window["right_return_pct"], float(returns[1]), places=12)
                    self.assertAlmostEqual(window["relative_return_pp"], float(returns[0] - returns[1]), places=12)
                    agreements = sum((a > 0) == (b > 0) and (a < 0) == (b < 0)
                                     for a, b in zip(*log_returns, strict=True))
                    self.assertEqual(window["direction_agreement"], agreements / hours)
            self.assertEqual(reasoning["independent_directional_sources"], 1)
            self.assertNotEqual(receipt["windows"][0]["correlation"], receipt["windows"][1]["correlation"])

            altered = deepcopy(cross)
            altered["pairs"][0]["raw_sha256"]["anchor"] = "0" * 64
            blocked = native_reply(altered)
            self.assertEqual(blocked["supplemental_context"], [])
            self.assertEqual(blocked["evidence_id"], reasoning["evidence_id"])

            from veto_research import api, objects, observatory

            actor = UUID("11111111-1111-4111-8111-111111111111")
            token = "x" * 48
            indexed = []

            @contextmanager
            def authenticated_session(supplied_actor):
                self.assertEqual(supplied_actor, actor)
                yield connection

            def track_index(sql, params):
                indexed.append(params)
                return execute(sql, params)

            flags = {
                "VETO_RESEARCH_GATEWAY_TOKEN": token,
                "VETO_CONTEXTUAL_AGENT_ENABLED": "true",
                "VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED": "true",
                "VETO_CONTINUOUS_MARKET_ENABLED": "true",
                "VETO_MARKET_BRIEF_SOURCE_APPROVED": "true",
            }
            headers = {"Authorization": "Bearer " + token, "X-Veto-Actor": str(actor)}
            with patch.dict("os.environ", flags), patch.object(api.db, "session", authenticated_session), \
                 patch.object(api.db, "quota", return_value=True), patch.object(market_brief, "now_ms", return_value=cutoff), \
                 patch.object(contextual_agent, "configured_objects", return_value=store), \
                 patch.object(objects, "configured_objects", return_value=store), \
                 patch.object(api.copilot, "active_provider") as provider, \
                 patch.object(observatory, "capture_agent", side_effect=lambda _, reply: reply), \
                 patch.object(connection, "execute", track_index), TestClient(api.app) as client:
                def ask(question, locale="en"):
                    indexed.clear()
                    response = client.post("/v1/contextual-agent", headers=headers, json={
                        "symbol": scope["symbol"], "locale": locale, "question": question,
                        "external_planner": True,
                    })
                    self.assertEqual(response.status_code, 200)
                    return response.json()

                cases = (
                    ("What is the correlation between BTC and ETH over 48h?", "en", 48, "48 hourly log returns"),
                    ("Какая корреляция между ETH и BTC за 24 часа?", "ru", 24, "24 часовым лог-доходностям"),
                )
                for question, locale, hours, expected in cases:
                    with self.subTest(question=question):
                        reply = ask(question, locale)
                        [item] = reply["evidence"]
                        self.assertEqual(item["tool"], "challenge")
                        self.assertEqual(reply["llm_calls_attempted"], 0)
                        self.assertIn(expected, reply["answer"])
                        self.assertNotIn("SOLUSDT", reply["answer"])
                        self.assertNotIn("hypothesis", item["payload"])
                        self.assertEqual(indexed, [("BTCUSDT", cutoff), ("BTCUSDT", cutoff, end),
                                                   ("ETHUSDT", cutoff, end)])
                        scoped = item["payload"]["correlation"]
                        self.assertEqual(scoped["state"], "COMPUTED")
                        self.assertEqual(scoped["peer"], "ETHUSDT")
                        self.assertEqual(scoped["as_of_ms"], cutoff)
                        self.assertFalse(scoped["causal_attribution"])
                        self.assertEqual(scoped["peer_evidence_id"], comparison["evidence_id"])
                        self.assertIn(comparison["evidence_id"], reply["answer"])
                        self.assertEqual(scoped["calculation_evidence"], {
                            **receipt, "windows": [w for w in receipt["windows"] if w["hours"] == hours],
                        })

                for question, locale, hours, expected in (
                    ("Compare returns for BTC and ETH over 48 hours", "en", 48, "48h close-to-close returns"),
                    ("Сравни доходность ETH и BTC за 24 часа", "ru", 24, "Доходность по закрытиям за 24 ч"),
                ):
                    with self.subTest(question=question):
                        reply = ask(question, locale)
                        [item] = reply["evidence"]
                        data = item["payload"]
                        self.assertEqual((item["tool"], data["state"]), ("challenge", "OBSERVED"))
                        self.assertEqual(reply["llm_calls_attempted"], 0)
                        self.assertIn(expected, reply["answer"])
                        self.assertIn(datetime.fromtimestamp(end/1000, UTC).strftime("%Y-%m-%d %H:%M UTC"),
                                      reply["answer"])
                        self.assertNotIn("SOLUSDT", reply["answer"])
                        self.assertNotIn("correlation", data)
                        self.assertEqual(indexed, [("BTCUSDT", cutoff), ("BTCUSDT", cutoff, end),
                                                   ("ETHUSDT", cutoff, end)])
                        scoped = data["relative_performance"]
                        self.assertEqual(scoped["state"], "COMPARED")
                        self.assertEqual(scoped["as_of_ms"], cutoff)
                        self.assertEqual(scoped["peer_evidence_id"], comparison["evidence_id"])
                        self.assertIn(scoped["peer_evidence_id"], reply["answer"])
                        self.assertIn(data["evidence_id"], reply["answer"])
                        calculation = scoped["calculation_evidence"]
                        self.assertEqual(calculation["version"], "relative-return-calculation-v1")
                        self.assertEqual(calculation["window_return_method"], "SIMPLE_CLOSE_TO_CLOSE_PERCENT")
                        self.assertEqual((calculation["anchor_raw_sha256"], calculation["peer_raw_sha256"]),
                                         (anchor_sha, peer_sha))
                        [window] = calculation["windows"]
                        self.assertEqual((window["hours"], window["samples"], window["start_ms"], window["end_ms"]),
                                         (hours, hours, end - hours * STEP, end))
                        left, right = ((closes[-1] / closes[-hours-1] - 1) * 100 for closes in (btc, eth))
                        self.assertAlmostEqual(window["left_return_pct"], float(left), places=12)
                        self.assertAlmostEqual(window["right_return_pct"], float(right), places=12)
                        self.assertAlmostEqual(window["relative_return_pp"], float(left-right), places=12)
                        self.assertEqual(scoped["higher_return_instrument"], "BTCUSDT" if left > right else "ETHUSDT")

                missing = ask("Correlation BTC and SOL over 48h")
                self.assertIn("BTCUSDT / SOLUSDT · 48h", missing["answer"])
                self.assertEqual(missing["evidence"][0]["payload"], {"state": "UNAVAILABLE"})
                self.assertNotIn("ETHUSDT", missing["answer"])

                missing_return = ask("Compare returns for BTC and SOL over 48h")
                self.assertIn("BTCUSDT / SOLUSDT · 48h", missing_return["answer"])
                self.assertEqual(missing_return["evidence"][0]["payload"], {"state": "UNAVAILABLE"})
                self.assertNotIn("ETHUSDT", missing_return["answer"])

                for question in ("Correlation ETH and SOL", "Correlation BTC and ETH over 72h",
                                 "Compare returns for ETH and SOL", "Compare returns for BTC and ETH over 72h"):
                    blocked_reply = ask(question)
                    self.assertEqual(blocked_reply["evidence"][0]["payload"], {"state": "UNAVAILABLE"})
                    self.assertEqual(indexed, [])
                provider.assert_not_called()

                database.execute("delete from genesis.market_observations where symbol = 'SOLUSDT' and observed_ms = ?", [end])
                record("SOLUSDT", 80, end + 200, flat=True)
                flat_reply = ask("Correlation BTC and SOL over 48h")
                flat = flat_reply["evidence"][0]["payload"]["correlation"]
                self.assertEqual(flat["state"], "UNDEFINED_LOW_VARIANCE")
                self.assertIsNone(flat["calculation_evidence"]["windows"][0]["correlation"])
                self.assertIn("undefined because return variance is too low", flat_reply["answer"])

                flat_returns = ask("Compare returns for BTC and SOL over 48h")
                flat_performance = flat_returns["evidence"][0]["payload"]["relative_performance"]
                self.assertEqual(flat_performance["state"], "COMPARED")
                self.assertEqual(flat_performance["calculation_evidence"]["windows"][0]["right_return_pct"], 0)
                self.assertIn("SOLUSDT +0.000%", flat_returns["answer"])

                database.execute("delete from genesis.market_observations where symbol = 'SOLUSDT' and observed_ms = ?", [end])
                record("SOLUSDT", 80, end + 200, scale=2)
                tie = ask("Compare returns for BTC and SOL over 48h")
                tied_performance = tie["evidence"][0]["payload"]["relative_performance"]
                self.assertEqual(tied_performance["state"], "TIED")
                self.assertIsNone(tied_performance["higher_return_instrument"])
                self.assertEqual(tied_performance["calculation_evidence"]["windows"][0]["relative_return_pp"], 0)
                self.assertIn("Returns were equal, a gap of 0 pp.", tie["answer"])


if __name__=='__main__':unittest.main()
