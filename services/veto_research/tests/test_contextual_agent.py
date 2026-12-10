from contextlib import contextmanager, nullcontext
from copy import deepcopy
from decimal import Decimal
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from uuid import UUID
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import contextual_agent as a,market_brief as mb
from veto_research.market import canonical,digest
from veto_research.objects import FilesystemObjects
from test_market_brief import fixture,BASE,STEP

NOW=BASE+80*STEP+1000
SCOPE={"symbol":"SOLUSDT","locale":"en","interval":"1h","mode":"research"}

class AgentTests(unittest.TestCase):
    def test_explicit_macro_dialogue_uses_the_official_snapshot_without_candles(self):
        from fastapi.testclient import TestClient
        from test_global_context import STAMP, cpi, cpi_history, fx, yields, yields_history
        from veto_research import api, observatory

        actor=UUID("11111111-1111-4111-8111-111111111111")
        token="x"*48
        headers={"Authorization":"Bearer "+token,"X-Veto-Actor":str(actor)}
        cutoff=STAMP+1000
        with TemporaryDirectory() as directory:
            store=FilesystemObjects(directory)
            receipts={}
            for source,raw,options in (("treasury_yields",yields_history(),{"year":2026}),
                                       ("bls_cpi",cpi_history(),{}),("ecb_fx",fx(),{})):
                store.put(raw)
                receipts[source]=a.gc.project(source,raw,STAMP,**options)
            artifact=store.put(canonical({"version":a.gc.VERSION,"created_ms":STAMP,"facts":receipts}))
            missing_treasury=store.put(canonical({"version":a.gc.VERSION,"created_ms":STAMP,
                                                "facts":{"ecb_fx":receipts["ecb_fx"]}}))
            store.put(yields())
            one_observation=store.put(canonical({"version":a.gc.VERSION,"created_ms":STAMP,
                "facts":{"treasury_yields":a.gc.project("treasury_yields",yields(),STAMP,year=2026)}}))
            store.put(cpi())
            cpi_without_previous=a.gc.project("bls_cpi",cpi(),STAMP)
            cpi_without_history=store.put(canonical({"version":a.gc.VERSION,"created_ms":STAMP,
                "facts":{"bls_cpi":cpi_without_previous}}))

            @contextmanager
            def session(session_actor):
                self.assertEqual(session_actor,actor)
                yield object()

            flags={"VETO_RESEARCH_GATEWAY_TOKEN":token,"VETO_CONTEXTUAL_AGENT_ENABLED":"true",
                   "VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"true","VETO_GLOBAL_CONTEXT_ARTIFACT_ID":artifact,
                   "VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED":"true","VETO_SEC_SOURCE_APPROVED":"false"}
            with patch.dict("os.environ",flags),patch.object(api.db,"session",session), \
                 patch.object(api.db,"quota",return_value=True) as quota,patch.object(mb,"now_ms",return_value=cutoff), \
                 patch.object(a.gc,"configured_objects",return_value=store),patch.object(store,"get",wraps=store.get) as reads, \
                 patch.object(a,"load_common_observation",return_value=(None,None)) as market_reads, \
                 patch.object(api.copilot,"active_provider",return_value="fixture") as provider, \
                 patch.object(a,"external_plan",return_value=["macro"]) as planner, \
                 patch.object(observatory,"capture_agent",side_effect=lambda _,reply:reply),TestClient(api.app) as client:
                def ask(question,locale="en",auth=headers,external_planner=True):
                    return client.post("/v1/contextual-agent",headers=auth,json={
                        "symbol":SCOPE["symbol"],"locale":locale,"question":question,"external_planner":external_planner,
                    })

                self.assertEqual(ask("Treasury yield curve",auth={}).status_code,404)
                quota.return_value=False
                self.assertEqual(ask("Treasury yield curve").status_code,429)
                quota.return_value=True
                reads.assert_not_called()

                for question,locale,source,expected in (
                    ("Treasury yield curve","en","treasury_yields","2Y 3.9%, 10Y 4.1%, spread 20.0 bps"),
                    ("Какая текущая кривая доходности США?","ru","treasury_yields","спред 20.0 bps"),
                    ("Show the latest U.S. CPI","en","bls_cpi","315, 5.0000% year over year"),
                    ("Курс ЕЦБ EUR/USD","ru","ecb_fx","1 EUR = 1.11 USD"),
                ):
                    with self.subTest(question=question):
                        reads.reset_mock()
                        response=ask(question,locale)
                        self.assertEqual(response.status_code,200)
                        reply=response.json()
                        [item]=reply["evidence"]
                        self.assertEqual(item["tool"],"macro")
                        data=item["payload"]
                        self.assertEqual(data["state"],"OBSERVED")
                        self.assertEqual(data["requested_sources"],[source])
                        self.assertEqual(data["facts"],{source:receipts[source]})
                        self.assertEqual(data["context_basis"],"REQUEST_SNAPSHOT")
                        self.assertNotIn("treasury_comparison",data)
                        self.assertNotIn("cpi_comparison",data)
                        self.assertNotIn("fx_conversion",data)
                        self.assertEqual(data["original_cutoff_ms"],cutoff)
                        self.assertEqual(reply["llm_calls_attempted"],0)
                        self.assertIn(expected,reply["answer"])
                        self.assertEqual([c.args[0] for c in reads.call_args_list],[artifact,receipts[source]["raw_sha256"]])

                for question,locale,source,target,amount,total,operation,expected in (
                    ("Переведи 1 250,50 EUR в USD","ru","EUR","USD","1250.50","1388.06","MULTIPLY_BY_RATE","1388,06 USD"),
                    ("How much is 100 USD in EUR?","en","USD","EUR","100.00","90.09","DIVIDE_BY_RATE","90.09 EUR"),
                    ("Convert 1.50 EUR to USD","en","EUR","USD","1.50","1.66","MULTIPLY_BY_RATE","1.66 USD"),
                    ("Convert -0.50 EUR to USD","en","EUR","USD","-0.50","-0.56","MULTIPLY_BY_RATE","-0.56 USD"),
                    ("0 USD to EUR","en","USD","EUR","0.00","0.00","DIVIDE_BY_RATE","0.00 EUR"),
                    ("Convert 100 euros to US dollars","en","EUR","USD","100.00","111.00","MULTIPLY_BY_RATE","111.00 USD"),
                    ("Переведи 1 250,50 долларов США в евро","ru","USD","EUR","1250.50","1126.58","DIVIDE_BY_RATE","1126,58 EUR"),
                ):
                    with self.subTest(question=question):
                        reads.reset_mock()
                        response=ask(question,locale)
                        self.assertEqual(response.status_code,200)
                        answer=response.json()
                        [item]=answer["evidence"]
                        data=item["payload"]
                        self.assertEqual(data["requested_sources"],["ecb_fx"])
                        self.assertEqual(data["facts"],{"ecb_fx":receipts["ecb_fx"]})
                        self.assertEqual(data["as_of_ms"],cutoff)
                        self.assertEqual(data["fx_conversion"],{
                            "version":"ecb-reference-fx-conversion-v1","source_currency":source,"target_currency":target,
                            "input_amount":amount,"converted_amount":total,"rate_usd_per_eur":"1.11",
                            "operation":operation,"rounding":"HALF_EVEN_TO_CENTS","observation_period":"2026-11-27",
                            "evidence_id":receipts["ecb_fx"]["evidence_id"],
                        })
                        self.assertEqual(answer["llm_calls_attempted"],0)
                        self.assertFalse(answer["grants_execution_authority"])
                        self.assertIn(expected,answer["answer"])
                        self.assertIn("2026-11-27",answer["answer"])
                        self.assertEqual([c.args[0] for c in reads.call_args_list],
                                         [artifact,receipts["ecb_fx"]["raw_sha256"]])
                        blocked=a.answer("EUR/USD reference rate",SCOPE,lambda _:data,as_of_ms=cutoff)
                        self.assertEqual(blocked["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

                for question,expected in (
                    ("Convert 1,000 EUR to USD","up to two decimal places"),
                    ("Convert 100 GBP to USD","supports EUR and USD"),
                    ("100 USD to EUR tomorrow","Specify an amount and both currencies"),
                ):
                    reads.reset_mock()
                    reply=ask(question).json()
                    self.assertEqual(reply["evidence"],[{"tool":"macro","payload":{"state":"UNAVAILABLE"}}])
                    self.assertIn(expected,reply["answer"])
                    reads.assert_not_called()

                with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_ARTIFACT_ID":one_observation}):
                    reads.reset_mock()
                    missing_rate=ask("Convert 100 EUR to USD").json()
                    self.assertEqual(missing_rate["evidence"][0]["payload"],{"state":"NO_CURRENT_MACRO_CONTEXT"})
                    self.assertIn("reference rate is unavailable",missing_rate["answer"])
                    self.assertEqual([c.args[0] for c in reads.call_args_list],[one_observation])

                with patch.object(mb,"now_ms",return_value=STAMP+3*a.gc.DAY):
                    reads.reset_mock()
                    stale_rate=ask("Convert 100 EUR to USD").json()
                    self.assertEqual(stale_rate["evidence"][0]["payload"],{"state":"NO_CURRENT_MACRO_CONTEXT"})
                    self.assertIn("reference rate is unavailable",stale_rate["answer"])
                    self.assertEqual([c.args[0] for c in reads.call_args_list],[artifact])

                for question,locale,expected in (
                    ("How has the US Treasury yield curve changed?","en","changed by +40.0 bps"),
                    ("Как изменилась кривая доходности США?","ru","Изменение спреда +40.0 б.п."),
                ):
                    with self.subTest(question=question):
                        reads.reset_mock()
                        answer=ask(question,locale).json()
                        [item]=answer["evidence"]
                        comparison=item["payload"]["treasury_comparison"]
                        self.assertEqual(comparison["state"],"COMPARED")
                        self.assertEqual(comparison["spread_change_bps"],"40.0")
                        self.assertEqual(comparison["previous"]["period"],"2026-11-25")
                        self.assertIn(expected,answer["answer"])
                        self.assertEqual([c.args[0] for c in reads.call_args_list],
                                         [artifact,receipts["treasury_yields"]["raw_sha256"]])
                        altered=deepcopy(item["payload"])
                        altered["treasury_comparison"]["spread_change_bps"]="400"
                        blocked=a.answer(question,{**SCOPE,"locale":locale},lambda _:altered,as_of_ms=cutoff)
                        self.assertEqual(blocked["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

                with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_ARTIFACT_ID":one_observation}):
                    single=ask("How did the Treasury 2s10s spread change?").json()
                    self.assertEqual(single["evidence"][0]["payload"]["treasury_comparison"]["state"],"INSUFFICIENT_HISTORY")
                    self.assertIn("no previous complete observation",single["answer"])

                for question,locale,expected in (
                    ("How has US CPI year-over-year changed?","en","changed by +3.0000 percentage points"),
                    ("Как изменилась годовая инфляция в США?","ru","Изменение годового темпа +3.0000 п.п."),
                ):
                    with self.subTest(question=question):
                        reads.reset_mock()
                        response=ask(question,locale)
                        self.assertEqual(response.status_code,200)
                        reply=response.json()
                        [item]=reply["evidence"]
                        data=item["payload"]
                        proof=data["cpi_comparison"]
                        self.assertEqual(data["requested_sources"],["bls_cpi"])
                        self.assertEqual(data["as_of_ms"],cutoff)
                        self.assertEqual(proof["state"],"COMPARED")
                        self.assertEqual(proof["previous"]["yoy_pct"],"2.0000")
                        self.assertEqual(proof["current"]["yoy_pct"],"5.0000")
                        self.assertEqual(proof["evidence_id"],receipts["bls_cpi"]["evidence_id"])
                        self.assertFalse(proof["historical_vintage_verified"])
                        self.assertEqual(reply["llm_calls_attempted"],0)
                        self.assertIn(expected,reply["answer"])
                        self.assertEqual([c.args[0] for c in reads.call_args_list],
                                         [artifact,receipts["bls_cpi"]["raw_sha256"]])

                        wrong_delta=deepcopy(data)
                        wrong_delta["cpi_comparison"]["change_pp"]="-3.0000"
                        wrong_month=deepcopy(data)
                        wrong_month["cpi_comparison"]["previous"]["period"]="2026-08"
                        for invalid in (wrong_delta,wrong_month):
                            blocked=a.answer(question,{**SCOPE,"locale":locale},lambda _:invalid,as_of_ms=cutoff)
                            self.assertEqual(blocked["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
                        unrequested=a.answer("US CPI",SCOPE,lambda _:data,as_of_ms=cutoff)
                        self.assertEqual(unrequested["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

                with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_ARTIFACT_ID":cpi_without_history}):
                    no_cpi_history=ask("US CPI YoY change").json()
                    data=no_cpi_history["evidence"][0]["payload"]
                    self.assertEqual(data["facts"]["bls_cpi"],cpi_without_previous)
                    self.assertEqual(data["cpi_comparison"]["state"],"INSUFFICIENT_HISTORY")
                    self.assertIn("2026-09 and 2025-09",no_cpi_history["answer"])
                    self.assertIn("5.0000% year over year",no_cpi_history["answer"])
                    self.assertNotIn("percentage points",no_cpi_history["answer"])

                for question,locale,sources,compare in (
                    ("Compare US CPI and Treasury yield curve","en",["bls_cpi","treasury_yields"],False),
                    ("Покажи ИПЦ США, курс ЕЦБ EUR/USD и кривую доходности США","ru",
                     ["bls_cpi","ecb_fx","treasury_yields"],False),
                    ("US CPI and how has the Treasury yield curve changed?","en",["bls_cpi","treasury_yields"],True),
                ):
                    with self.subTest(question=question):
                        reads.reset_mock()
                        response=ask(question,locale)
                        self.assertEqual(response.status_code,200)
                        reply=response.json()
                        [item]=reply["evidence"]
                        self.assertEqual(item["tool"],"macro")
                        data=item["payload"]
                        self.assertEqual(data["state"],"OBSERVED")
                        self.assertEqual(data["requested_sources"],sources)
                        self.assertEqual(data["facts"],{source:receipts[source] for source in sources})
                        self.assertEqual(data["missing"],{})
                        self.assertEqual(data["original_cutoff_ms"],cutoff)
                        self.assertEqual(data["as_of_ms"],cutoff)
                        self.assertEqual("treasury_comparison" in data,compare)
                        self.assertNotIn("cpi_comparison",data)
                        self.assertEqual(reply["llm_calls_attempted"],0)
                        for fact in data["facts"].values():
                            self.assertIn(fact["evidence_id"],reply["answer"])
                        self.assertEqual([c.args[0] for c in reads.call_args_list],
                                         [artifact]+[receipts[source]["raw_sha256"] for source in sources])

                        wrong_scope=a.answer("EUR/USD reference rate",SCOPE,lambda _:data,as_of_ms=cutoff)
                        self.assertEqual(wrong_scope["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
                        omitted=deepcopy(data)
                        del omitted["facts"]["bls_cpi"]
                        wrong_coverage=a.answer(question,{**SCOPE,"locale":locale},lambda _:omitted,as_of_ms=cutoff)
                        self.assertEqual(wrong_coverage["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

                reads.reset_mock()
                combined=ask("US CPI YoY change and Treasury 2s10s spread change").json()
                [item]=combined["evidence"]
                data=item["payload"]
                self.assertEqual(data["requested_sources"],["bls_cpi","treasury_yields"])
                self.assertEqual(data["cpi_comparison"]["change_pp"],"3.0000")
                self.assertEqual(data["treasury_comparison"]["spread_change_bps"],"40.0")
                self.assertEqual([c.args[0] for c in reads.call_args_list],
                                 [artifact,receipts["bls_cpi"]["raw_sha256"],receipts["treasury_yields"]["raw_sha256"]])

                with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_ARTIFACT_ID":missing_treasury}):
                    reads.reset_mock()
                    absent=ask("Treasury yield curve").json()
                    self.assertEqual(absent["evidence"],[{"tool":"macro","payload":{"state":"NO_CURRENT_MACRO_CONTEXT"}}])
                    self.assertIn("US Treasury 2–10-year yields",absent["answer"])
                    self.assertNotIn("1.11 USD",absent["answer"])
                    self.assertEqual([c.args[0] for c in reads.call_args_list],[missing_treasury])

                    partial=ask("EUR/USD reference rate and Treasury yield curve").json()
                    [item]=partial["evidence"]
                    data=item["payload"]
                    self.assertEqual(data["state"],"OBSERVED")
                    self.assertEqual(data["requested_sources"],["ecb_fx","treasury_yields"])
                    self.assertEqual(data["facts"],{"ecb_fx":receipts["ecb_fx"]})
                    self.assertEqual(data["missing"],{"treasury_yields":"UNAVAILABLE"})
                    self.assertIn("US Treasury 2–10-year yields",partial["answer"])

                    absent=ask("CPI and Treasury yield curve").json()
                    self.assertEqual(absent["evidence"],[{"tool":"macro","payload":{"state":"NO_CURRENT_MACRO_CONTEXT"}}])
                    self.assertIn("US CPI-U, US Treasury 2–10-year yields",absent["answer"])
                    self.assertNotIn("1.11 USD",absent["answer"])

                with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"false"}):
                    reads.reset_mock()
                    denied=ask("CPI").json()
                    self.assertEqual(denied["evidence"][0]["payload"],{"state":"NOT_CONFIGURED"})
                    reads.assert_not_called()

                provider.assert_not_called()
                planner.assert_not_called()
                market_reads.assert_not_called()

                response=ask("Market price and Treasury yield curve",external_planner=False)
                self.assertEqual(response.status_code,200)
                self.assertEqual([e["payload"]["state"] for e in response.json()["evidence"]],
                                 ["NO_VERIFIED_OBSERVATION","NO_VERIFIED_OBSERVATION"])
                market_reads.assert_called_once()

                earlier=STAMP-STEP
                rows=fixture()
                offset=earlier-(BASE+80*STEP)
                for row in rows:
                    row[0]+=offset
                    row[6]+=offset
                raw=json.dumps(rows).encode()
                brief=mb.analyze(SCOPE["symbol"],raw,earlier,earlier+100)
                brief["global_context"]={"artifact_id":artifact}
                index={"artifact_id":store.put(canonical(brief)),"raw_sha256":store.put(raw),
                       "evidence_id":brief["evidence"]["id"],"observed_ms":earlier,"available_ms":earlier+200}
                market_reads.return_value=(a.verify_observation(index,SCOPE["symbol"],cutoff,store),store)
                mixed=ask("Market price and Treasury yield curve",external_planner=False).json()
                self.assertEqual([e["payload"]["state"] for e in mixed["evidence"]],["OBSERVED","UNAVAILABLE"])
                self.assertNotIn("20.0 bps",mixed["answer"])

    def test_dialogue_compares_only_the_previous_verified_close(self):
        from fastapi.testclient import TestClient
        from veto_research import api, observatory

        end = NOW - 1000
        actor = UUID("11111111-1111-4111-8111-111111111111")
        token = "x" * 48
        headers = {"Authorization": "Bearer " + token, "X-Veto-Actor": str(actor)}
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)

            def record(rows, observed_ms):
                raw = json.dumps(rows).encode()
                brief = mb.analyze(SCOPE["symbol"], raw, observed_ms, observed_ms + 100)
                return {
                    "artifact_id": store.put(canonical(brief)), "raw_sha256": store.put(raw),
                    "evidence_id": brief["evidence"]["id"], "observed_ms": observed_ms,
                    "available_ms": observed_ms + 200,
                }

            current = record(fixture(), end)
            previous = record(fixture(79), end - STEP)
            changed = fixture(79)
            changed[-1][4] = "178.5"
            revision = record(changed, end - STEP)
            baseline = previous
            request_cutoff = NOW
            conn = Mock()

            def query(sql, params):
                self.assertEqual(params[0], SCOPE["symbol"])
                if len(params) == 2:
                    self.assertEqual(params[1], request_cutoff)
                    return Mock(**{"fetchone.return_value": current})
                self.assertIn("and observed_ms=%s", sql)
                self.assertEqual(params[1:], (end - 1, end - STEP))
                row = baseline if baseline and baseline["available_ms"] <= params[1] else None
                return Mock(**{"fetchone.return_value": row})

            conn.execute.side_effect = query

            @contextmanager
            def session(session_actor):
                self.assertEqual(session_actor, actor)
                yield conn

            with patch.dict("os.environ", {"VETO_RESEARCH_GATEWAY_TOKEN": token,
                                           "VETO_CONTEXTUAL_AGENT_ENABLED": "true"}), \
                 patch.object(api.db, "session", session), patch.object(api.db, "quota", return_value=True), \
                 patch.object(mb, "now_ms", side_effect=lambda: request_cutoff), patch.object(a, "configured_objects", return_value=store), \
                 patch.object(observatory, "capture_agent", side_effect=lambda _, reply: reply), TestClient(api.app) as client:
                def ask(question, locale="en", state="OBSERVED"):
                    conn.execute.reset_mock()
                    resp = client.post("/v1/contextual-agent", headers=headers,
                                       json={"symbol": SCOPE["symbol"], "locale": locale, "question": question})
                    self.assertEqual(resp.status_code, 200)
                    reply = resp.json()
                    [evidence] = reply["evidence"]
                    self.assertEqual(evidence["tool"], "market")
                    self.assertEqual(evidence["payload"]["state"], state)
                    self.assertEqual(reply["llm_calls_attempted"], 0)
                    self.assertFalse(reply["grants_execution_authority"])
                    return reply["answer"], evidence["payload"]

                _, market = ask("Market price")
                self.assertNotIn("observation_comparison", market)
                self.assertEqual(conn.execute.call_count, 1)

                for question, locale in (("What changed since the previous close?", "en"),
                                         ("Что изменилось с прошлого закрытия?", "ru")):
                    with self.subTest(locale=locale):
                        answer, market = ask(question, locale)
                        comparison = market["observation_comparison"]
                        self.assertEqual(comparison["state"], "COMPARED")
                        self.assertEqual(comparison["previous"]["artifact_id"], previous["artifact_id"])
                        self.assertEqual(comparison["previous"]["available_ms"], previous["available_ms"])
                        self.assertAlmostEqual(comparison["close_change_pct"], float((Decimal(180) / Decimal(179) - 1) * 100), places=12)
                        self.assertIn("[" + previous["evidence_id"] + "]", answer)
                        self.assertIn("[" + current["evidence_id"] + "]", answer)
                        self.assertEqual(conn.execute.call_count, 2)

                baseline = revision
                answer, market = ask("Compare with the previous verified observation")
                comparison = market["observation_comparison"]
                self.assertEqual(comparison["state"], "BASELINE_CONFLICT")
                self.assertIsNone(comparison["close_change_pct"])
                self.assertIn("The archives disagree", answer)
                self.assertNotIn("1h +0.56%", answer)

                for row, reason in ((None, "MISSING_BASELINE"),
                                    ({**previous, "available_ms": end}, "MISSING_BASELINE"),
                                    ({**previous, "raw_sha256": "0" * 64}, "UNVERIFIED_BASELINE")):
                    with self.subTest(reason=reason, row=row):
                        baseline = row
                        _, market = ask("What changed since the last close?")
                        self.assertEqual(market["observation_comparison"]["state"], "UNAVAILABLE")
                        self.assertEqual(market["observation_comparison"]["reason"], reason)

                request_cutoff = end + 2 * STEP
                _, market = ask("What changed since the previous close?", state="HISTORICAL_STALE")
                self.assertEqual(market["observation_comparison"]["reason"], "HISTORICAL_CURRENT")
                self.assertEqual(conn.execute.call_count, 1)

    def test_native_return_evidence_replays_inputs_on_both_server_paths(self):
        from veto_research.model_gateway import plan

        # The 4h window ends three hours before the latest closed candle.
        observed_ms = BASE + 79 * STEP
        cutoff = observed_ms + 1000
        rows = fixture()
        raw = json.dumps(rows).encode()
        brief = mb.analyze(SCOPE["symbol"], raw, observed_ms, observed_ms + 100)
        closes = {row[6] + 1: Decimal(row[4]) for row in rows if row[6] < observed_ms}
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            index = {
                "artifact_id": store.put(canonical(brief)), "raw_sha256": store.put(raw),
                "evidence_id": brief["evidence"]["id"], "observed_ms": observed_ms,
                "available_ms": cutoff,
            }
            observation = a.verify_observation(index, SCOPE["symbol"], cutoff, store)
            native = plan(index, SCOPE["symbol"], cutoff, store, provider="OPENAI")
            self.assertEqual(native["state"], "NATIVE_ONLY_EXTERNAL_BLOCKED")
            self.assertEqual(native["llm_calls_attempted"], 0)
            legacy = plan(
                index, SCOPE["symbol"], cutoff, store,
                verify=lambda *_: {key: value for key, value in observation.items() if key != "candles"},
            )
            self.assertEqual(native["native"]["payload_hash"], legacy["native"]["payload_hash"])

            for question, locale in (("Explain the reasoning", "en"), ("Объясни рассуждение", "ru")):
                with self.subTest(locale=locale):
                    reply = a.answer(
                        question, {**SCOPE, "locale": locale},
                        lambda tool: a.project(tool, observation, cutoff, store), as_of_ms=cutoff,
                    )
                    challenge = next(e["payload"] for e in reply["evidence"] if e["tool"] == "challenge")
                    proof = challenge["reasoning"]["calculation_evidence"]
                    self.assertEqual(proof, native["native"]["calculation_evidence"])
                    self.assertEqual(proof["version"], "close-to-close-return-v1")
                    self.assertEqual(proof["evidence_id"], index["evidence_id"])
                    self.assertEqual(proof["raw_sha256"], index["raw_sha256"])
                    self.assertEqual(proof["price_unit"], "USDT")
                    expected = (
                        ("return_1h_pct", 1, observed_ms),
                        ("last_complete_4h_return_pct", 4, BASE + 76 * STEP),
                        ("return_24h_pct", 24, observed_ms),
                    )
                    for window, (metric, hours, end_ms) in zip(proof["windows"], expected, strict=True):
                        start_ms = end_ms - hours * STEP
                        start, end = closes[start_ms], closes[end_ms]
                        self.assertEqual((window["metric"], window["hours"]), (metric, hours))
                        self.assertEqual((window["start_ms"], window["end_ms"]), (start_ms, end_ms))
                        self.assertEqual((window["start_close"], window["end_close"]), (float(start), float(end)))
                        self.assertAlmostEqual(window["return_pct"], float((end / start - 1) * 100), places=12)
                    self.assertEqual(challenge["reasoning"]["independent_directional_sources"], 1)
                    self.assertIn("Не оценено в этом рассуждении:" if locale=="ru" else
                                  "Not evaluated in this reasoning:", reply["answer"])
                    self.assertIn("стакан заявок" if locale=="ru" else "order book",reply["answer"])
                    self.assertIsNone(challenge["reasoning"]["expected_value"])
                    self.assertFalse(reply["grants_execution_authority"])

    def test_native_return_evidence_withholds_conflicts_and_stale_inputs(self):
        raw = json.dumps(fixture()).encode()
        brief = mb.analyze(SCOPE["symbol"], raw, NOW - 1000, NOW - 100)
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            index = {
                "artifact_id": store.put(canonical(brief)), "raw_sha256": store.put(raw),
                "evidence_id": brief["evidence"]["id"], "observed_ms": NOW - 1000,
                "available_ms": NOW,
            }
            verified = a.verify_observation(index, SCOPE["symbol"], NOW, store)
            for field, bad_value in (("return_1h_pct", 10), ("last_complete_4h_end_ms", NOW - STEP - 1000)):
                with self.subTest(field=field):
                    inconsistent = deepcopy(verified)
                    inconsistent["brief"]["facts"][field] = bad_value
                    result = a.project("challenge", inconsistent, NOW, store)
                    self.assertNotIn("reasoning", result)
            wrong_receipt = deepcopy(verified)
            wrong_receipt["candles"]["evidence_id"] = "a" * 64
            self.assertNotIn("reasoning", a.project("challenge", wrong_receipt, NOW, store))
            too_few = deepcopy(verified)
            too_few["candles"]["bars"] = too_few["candles"]["bars"][-24:]
            self.assertNotIn("reasoning", a.project("challenge", too_few, NOW, store))
            stale_cutoff = index["observed_ms"] + 2 * STEP
            stale = a.verify_observation(index, SCOPE["symbol"], stale_cutoff, store)
            result = a.project("challenge", stale, stale_cutoff, store)
            self.assertEqual(result["state"], "HISTORICAL_STALE")
            self.assertNotIn("reasoning", result)

    def test_market_only_answer_rejects_return_that_disagrees_with_candles(self):
        raw = json.dumps(fixture()).encode()
        brief = mb.analyze(SCOPE["symbol"], raw, NOW - 1000, NOW - 100)
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            index = {
                "artifact_id": store.put(canonical(brief)), "raw_sha256": store.put(raw),
                "evidence_id": brief["evidence"]["id"], "observed_ms": NOW - 1000,
                "available_ms": NOW,
            }
            observation = a.verify_observation(index, SCOPE["symbol"], NOW, store)
            market = a.project("market", observation, NOW, store)
            challenge = a.project("challenge", observation, NOW, store)

            wrong_value = deepcopy(market)
            wrong_value["facts"]["return_24h_pct"] = 42
            blocked = a.answer("Market price", SCOPE, lambda _: wrong_value, as_of_ms=NOW)
            self.assertEqual(blocked["evidence"], [{"tool": "market", "payload": {"state": "UNAVAILABLE"}}])
            self.assertNotIn("+42.00%", blocked["answer"])

            for question, locale in (("Market price", "en"), ("Цена на рынке", "ru")):
                with self.subTest(locale=locale):
                    reply = a.answer(question, {**SCOPE, "locale": locale}, lambda _: market, as_of_ms=NOW)
                    [item] = reply["evidence"]
                    self.assertEqual(item["tool"], "market")
                    self.assertEqual(item["payload"]["calculation_evidence"],
                                     challenge["reasoning"]["calculation_evidence"])

            wrong_proof = deepcopy(market)
            wrong_proof["calculation_evidence"]["windows"][1]["end_ms"] -= STEP
            blocked = a.answer("Market price", SCOPE, lambda _: wrong_proof, as_of_ms=NOW)
            self.assertEqual(blocked["evidence"][0]["payload"], {"state": "UNAVAILABLE"})

            combined = {"market": market, "challenge": challenge}
            consistent = a.answer("Market challenge", SCOPE, combined.__getitem__, as_of_ms=NOW)
            self.assertEqual([e["payload"]["state"] for e in consistent["evidence"]], ["OBSERVED", "OBSERVED"])
            forged = deepcopy(challenge)
            forged["reasoning"]["calculation_evidence"]["raw_sha256"] = "0" * 64
            mismatched = {"market": market, "challenge": forged}
            blocked = a.answer("Market challenge", SCOPE, mismatched.__getitem__, as_of_ms=NOW)
            self.assertEqual([e["payload"]["state"] for e in blocked["evidence"]], ["UNAVAILABLE", "UNAVAILABLE"])

            historical_cutoff = index["observed_ms"] + 2 * STEP
            old = a.verify_observation(index, SCOPE["symbol"], historical_cutoff, store)
            historical = a.answer(
                "Market price", SCOPE, lambda tool: a.project(tool, old, historical_cutoff, store),
                as_of_ms=historical_cutoff,
            )
            payload = historical["evidence"][0]["payload"]
            self.assertEqual(payload["state"], "HISTORICAL_STALE")
            self.assertEqual(payload["calculation_evidence"], market["calculation_evidence"])

    def test_realized_volatility_uses_two_closed_windows_from_one_archive(self):
        from fastapi.testclient import TestClient
        from veto_research import api, observatory

        end = NOW - 1000
        actor = UUID("11111111-1111-4111-8111-111111111111")
        token = "x" * 48
        headers = {"Authorization": "Bearer " + token, "X-Veto-Actor": str(actor)}
        rows = fixture(81)
        for i, row in enumerate(rows[-25:-1]):
            price = Decimal(row[4]) + (10 if i % 2 else -8)
            row[1:5] = [str(p) for p in (price, price+1, price-1, price)]
        rows[-1][1:5] = ["20000", "21000", "19000", "21000"]
        raw = json.dumps(rows).encode()
        brief = mb.analyze(SCOPE["symbol"], raw, end, end + 100)
        closes = [Decimal(row[4]) for row in rows[:-1]]

        def reference(series):
            logs = [(right/left).ln() for left, right in zip(series, series[1:])]
            self.assertEqual(len(logs), 24)
            mean = sum(logs) / len(logs)
            return (sum((value-mean)**2 for value in logs) / (len(logs)-1)).sqrt() * 100

        previous, latest = reference(closes[-49:-24]), reference(closes[-25:])
        self.assertGreater(latest, previous)
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            readable = {
                "artifact_id": store.put(canonical(brief)), "raw_sha256": store.put(raw),
                "evidence_id": brief["evidence"]["id"], "observed_ms": end, "available_ms": end+200,
            }
            cutoff = NOW
            row = readable
            db = Mock()

            def lookup(_, params):
                self.assertEqual(params, (SCOPE["symbol"], cutoff))
                return Mock(**{"fetchone.return_value": row})

            db.execute.side_effect = lookup

            @contextmanager
            def session(session_actor):
                self.assertEqual(session_actor, actor)
                yield db

            flags = {"VETO_RESEARCH_GATEWAY_TOKEN": token, "VETO_CONTEXTUAL_AGENT_ENABLED": "true",
                     "VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED": "true"}
            with patch.dict("os.environ", flags), patch.object(api.db, "session", session), \
                 patch.object(api.db, "quota", return_value=True), patch.object(mb, "now_ms", side_effect=lambda: cutoff), \
                 patch.object(a, "configured_objects", return_value=store), \
                 patch.object(store, "get", wraps=store.get) as reads, patch.object(api.copilot, "active_provider") as provider, \
                 patch.object(observatory, "capture_agent", side_effect=lambda _, reply: reply), TestClient(api.app) as client:
                def ask(question, locale="en", external_planner=True):
                    db.execute.reset_mock()
                    reads.reset_mock()
                    response = client.post("/v1/contextual-agent", headers=headers, json={
                        "symbol": SCOPE["symbol"], "locale": locale, "question": question,
                        "external_planner": external_planner,
                    })
                    self.assertEqual(response.status_code, 200)
                    reply = response.json()
                    self.assertEqual((reply["llm_calls_attempted"], reply["decision"]), (0, "WAIT"))
                    self.assertFalse(reply["grants_execution_authority"])
                    [item] = reply["evidence"]
                    self.assertEqual(item["tool"], "market")
                    return item["payload"], reply["answer"]

                for question, locale, comparison, text in (
                    ("Show realized volatility for SOL over the last 24 hours", "en", False, "without annualization"),
                    ("Какая волатильность SOL за последние 24 часа?", "ru", False, "без годового пересчёта"),
                    ("How has SOL volatility changed?", "en", True, "Previous 24h"),
                    ("Как изменилась волатильность SOL?", "ru", True, "Предыдущие 24 ч"),
                ):
                    with self.subTest(question=question):
                        payload, answer = ask(question, locale)
                        self.assertEqual(payload["state"], "OBSERVED")
                        proof = payload["volatility"]
                        self.assertEqual(proof["method"], "SAMPLE_STDEV_HOURLY_LOG_RETURNS")
                        self.assertFalse(proof["annualized"])
                        self.assertEqual(proof["unit"], "PERCENT")
                        self.assertEqual((proof["as_of_ms"], proof["raw_sha256"]), (cutoff, readable["raw_sha256"]))
                        self.assertEqual(payload["evidence_id"], readable["evidence_id"])
                        current = proof["recent"]
                        self.assertEqual((current["start_ms"], current["end_ms"], current["samples"]),
                                         (end-24*STEP, end, 24))
                        self.assertAlmostEqual(current["volatility_pct"], float(latest), places=12)
                        self.assertEqual("previous" in proof, comparison)
                        self.assertEqual("change_pp" in proof, comparison)
                        self.assertNotIn("returns", payload)
                        if comparison:
                            old = proof["previous"]
                            self.assertEqual((old["start_ms"], old["end_ms"], old["samples"]),
                                             (end-48*STEP, end-24*STEP, 24))
                            self.assertAlmostEqual(old["volatility_pct"], float(previous), places=12)
                            self.assertAlmostEqual(proof["change_pp"], float(latest-previous), places=12)
                        self.assertIn(text, answer)
                        self.assertIn("[" + readable["evidence_id"] + "]", answer)
                        self.assertEqual([call.args[0] for call in reads.call_args_list],
                                         [readable["artifact_id"], readable["raw_sha256"]])
                        db.execute.assert_called_once()

                return_now = (closes[-1]/closes[-25]-1)*100
                return_before = (closes[-25]/closes[-49]-1)*100
                for question, locale, comparison, text in (
                    ("What were the return and realized volatility for SOL over the last 24 hours?",
                     "en", False, "Close-to-close return for the same 24h"),
                    ("Покажи волатильность и доходность SOL за 24 часа", "ru", False, "Доходность по закрытиям"),
                    ("How have SOL returns and volatility changed?", "en", True, "Return change"),
                    ("Как изменились доходность и волатильность SOL?", "ru", True, "Изменение доходности"),
                ):
                    with self.subTest(question=question):
                        payload, answer = ask(question, locale)
                        self.assertEqual(payload["state"], "OBSERVED")
                        vol, returns = payload["volatility"], payload["returns"]
                        self.assertEqual(returns["method"], "SIMPLE_CLOSE_TO_CLOSE_PERCENT")
                        self.assertEqual(returns["unit"], "PERCENT")
                        self.assertEqual((returns["as_of_ms"], returns["raw_sha256"]),
                                         (vol["as_of_ms"], vol["raw_sha256"]))
                        self.assertEqual("previous" in returns, comparison)
                        self.assertEqual("previous" in vol, comparison)
                        windows = [("recent", return_now, closes[-25], closes[-1])]
                        if comparison:
                            windows.append(("previous", return_before, closes[-49], closes[-25]))
                            self.assertAlmostEqual(returns["change_pp"], float(return_now-return_before), places=12)
                            self.assertAlmostEqual(vol["change_pp"], float(latest-previous), places=12)
                        for key, rate, start_close, end_close in windows:
                            window = returns[key]
                            self.assertEqual((window["start_ms"], window["end_ms"]),
                                             (vol[key]["start_ms"], vol[key]["end_ms"]))
                            self.assertEqual((window["start_close"], window["end_close"]),
                                             (float(start_close), float(end_close)))
                            self.assertAlmostEqual(window["return_pct"], float(rate), places=12)
                        self.assertAlmostEqual(vol["recent"]["volatility_pct"], float(latest), places=12)
                        self.assertIn(text, answer)
                        self.assertEqual(answer.count("[" + readable["evidence_id"] + "]"), 1)
                        self.assertEqual([call.args[0] for call in reads.call_args_list],
                                         [readable["artifact_id"], readable["raw_sha256"]])
                        db.execute.assert_called_once()

                for question in ("Show return and annualized volatility for SOL",
                                 "Доходность и волатильность SOL за 48 часов",
                                 "Show return and volatility for SOL and BTC"):
                    payload, _ = ask(question)
                    self.assertEqual(payload, {"state": "UNAVAILABLE"})
                    db.execute.assert_not_called()
                    reads.assert_not_called()

                for question in ("Realized volatility SOL over 48h", "Annualized volatility for SOL", "Volatility for BTC"):
                    payload, _ = ask(question)
                    self.assertEqual(payload, {"state": "UNAVAILABLE"})
                    db.execute.assert_not_called()
                    reads.assert_not_called()
                provider.assert_not_called()

                row = None
                payload, answer = ask("Realized volatility for SOL")
                self.assertEqual(payload, {"state": "UNAVAILABLE"})
                self.assertIn("Current verified hourly candles", answer)
                reads.assert_not_called()

                row = readable
                cutoff = end + 2*STEP
                payload, _ = ask("Realized volatility for SOL")
                self.assertEqual(payload, {"state": "UNAVAILABLE"})
                payload, answer = ask("Show returns and volatility for SOL")
                self.assertEqual(payload, {"state": "UNAVAILABLE"})
                self.assertIn("return and volatility calculations are unavailable", answer)
                generic, _ = ask("Market price", external_planner=False)
                self.assertEqual(generic["state"], "HISTORICAL_STALE")
                self.assertNotIn("volatility", generic)

            verified = a.verify_observation(readable, SCOPE["symbol"], NOW, store)
            forged = a.project("market", verified, NOW, store)
            forged["facts"]["realized_hourly_log_volatility_24h_pct"] += 10
            blocked = a.answer("Realized volatility for SOL", SCOPE, lambda _: forged, as_of_ms=NOW)
            self.assertEqual(blocked["evidence"][0]["payload"], {"state": "UNAVAILABLE"})

            invalid_returns = a.project("market", verified, NOW, store)
            invalid_returns["calculation_evidence"]["windows"][-1]["return_pct"] += 10
            blocked = a.answer("Show returns and volatility for SOL", SCOPE, lambda _: invalid_returns,
                               as_of_ms=NOW)
            self.assertEqual(blocked["evidence"][0]["payload"], {"state": "UNAVAILABLE"})

    def test_core05_deep_research_bounded_public_plan(self):
        for question,locale in (("Deep research on SOL","en"),("Глубокое исследование SOL","ru"),
                                ("Углублённый анализ SOL","ru")):
            read=Mock(return_value={"state":"UNAVAILABLE"})
            planner=Mock(return_value=["market"])
            out=a.answer(question,{**SCOPE,"locale":locale},read,planner=planner,as_of_ms=NOW)
            self.assertEqual([call.args[0] for call in read.call_args_list],list(a.PUBLIC_TOOLS))
            self.assertEqual(out["mode"],"RULE_BASED")
            self.assertEqual(out["llm_calls_attempted"],0)
            self.assertEqual(out["decision"],"WAIT")
            self.assertFalse(out["grants_execution_authority"])
            self.assertIn("0/4",out["answer"])
            self.assertIn("PARTIAL_OR_UNAVAILABLE",out["answer"])
            planner.assert_not_called()

    def test_deep_research_progress_counts_attempts_and_finishes_after_manifest(self):
        events=[]
        read=Mock(return_value={"state":"UNAVAILABLE"})
        out=a.answer("deep research",SCOPE,read,as_of_ms=NOW,on_research_progress=events.append)
        self.assertEqual([e["phase"] for e in events],["READING"]*4+["RECONCILING","REPORT_READY"])
        self.assertEqual([e["attempted_sections"] for e in events],[0,1,2,3,4,4])
        self.assertTrue(events[-1]["coverage_finalized"])
        self.assertEqual(out["research"]["observed"],0)
        self.assertEqual(read.call_count,4)

    def test_deep_research_checkpoints_preserve_attempted_prefix(self):
        from veto_research.research_checkpoint import restore
        saved=[]
        read=Mock(return_value={"state":"UNAVAILABLE"})
        question="deep research"
        out=a.answer(question,SCOPE,read,as_of_ms=NOW,on_research_checkpoint=saved.append)
        self.assertEqual([s["attempted_sections"] for s in saved],[1,2,3,4])
        self.assertEqual(saved[0]["evidence"],out["evidence"][:1])
        self.assertEqual(restore(saved[1],question,SCOPE,NOW,
                                 lambda *_:{"state":"UNAVAILABLE"}),out["evidence"][:2])
        self.assertEqual(out["research"]["observed"],0)
        a.answer("market overview",SCOPE,read,as_of_ms=NOW,on_research_checkpoint=saved.append)
        self.assertEqual(len(saved),4)

    def test_deep_research_cancellation_between_reads_or_before_report(self):
        from veto_research.research_lifecycle import ResearchCancelled
        for target,count in (("READING",1),("RECONCILING",4)):
            events=[]
            read=Mock(return_value={"state":"UNAVAILABLE"})
            def cancelled():
                return any(e["phase"]==target and e["attempted_sections"]==count for e in events)
            with self.assertRaisesRegex(ResearchCancelled,"RESEARCH_CANCELLED"):
                a.answer("deep research",SCOPE,read,as_of_ms=NOW,
                         on_research_progress=events.append,should_cancel_research=cancelled)
            self.assertEqual(read.call_count,count)
            self.assertFalse(any(e["phase"]=="REPORT_READY" for e in events))

    def test_core05_private_or_invalid_scope_never_expands(self):
        for question in ("deep research on my portfolio","deep research funding",
                         "deep research Sentinel watch","deep research api_key=secret",
                         "глубокое исследование моего кошелька и стакана"):
            self.assertFalse(a.deep_research_requested(question,SCOPE))
        self.assertFalse(a.deep_research_requested("deep research",{**SCOPE,"interval":"15m"}))
        self.assertFalse(a.deep_research_requested("ordinary market overview",SCOPE))

    def test_core05_report_fingerprint_and_staleness(self):
        read=lambda _:{"state":"UNAVAILABLE"}
        first=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        second=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        third=a.answer("deep research",SCOPE,read,as_of_ms=NOW+1)
        self.assertEqual(first,second)
        self.assertNotEqual(first["answer"],third["answer"])
        evidence=[{"tool":name,"payload":{"state":"UNAVAILABLE"}} for name in a.PUBLIC_TOOLS]
        evidence[0]["payload"]["state"]="HISTORICAL_STALE"
        text=a.deep_research_report(evidence,SCOPE,NOW)
        self.assertIn("0/4 current, 1 historical, 3 unavailable",text)
        self.assertIn("not independent-source count",text)
        with self.assertRaises(ValueError):
            a.deep_research_report(evidence[::-1],SCOPE,NOW)

    def test_deep_research_rejects_inconsistent_precomputed_manifest(self):
        evidence=[{"tool":name,"payload":{"state":"UNAVAILABLE"}} for name in a.PUBLIC_TOOLS]
        manifest=a.deep_research_manifest(evidence,SCOPE,NOW)
        for change in ({"observed":4},{"evidence_fingerprint":"a"*64},{"as_of_ms":NOW+1}):
            with self.subTest(change=change),self.assertRaisesRegex(ValueError,"manifest mismatch"):
                a.deep_research_report(evidence,SCOPE,NOW,manifest={**manifest,**change})
        self.assertIn("0/4 current",a.deep_research_report(evidence,SCOPE,NOW,manifest=manifest))

    def test_deep_research_discloses_macro_sources_separately_from_sections(self):
        evidence=[{"tool":name,"payload":{"state":"OBSERVED"}} for name in a.PUBLIC_TOOLS]
        macro=next(item["payload"] for item in evidence if item["tool"]=="macro")
        from test_global_context import STAMP, cpi
        macro.update(facts={"bls_cpi":a.gc.project("bls_cpi",cpi(),STAMP)},missing={"ecb_fx":"STALE","treasury_yields":"UNAVAILABLE"})
        for locale,expected in (("en","Core macro source coverage: 1/3."),
                                ("ru","Покрытие основных макроисточников: 1/3.")):
            scope={**SCOPE,"locale":locale}
            manifest=a.deep_research_manifest(evidence,scope,NOW)
            self.assertEqual(manifest["observed"],4)
            self.assertEqual(manifest["status"],"COMPLETE_SECTION_COVERAGE")
            report=a.deep_research_report(evidence,scope,NOW,manifest=manifest)
            self.assertIn(expected,report)
            self.assertIn(a.MACRO_SOURCE_LABELS["ecb_fx"][locale=="en"],report)
            self.assertIn("макро: ограничено" if locale=="ru" else "macro: limited",report)
            self.assertIn("не независимые голоса" if locale=="ru" else "not independent model votes",report)
        # Empty source objects cannot be represented as verified coverage.
        macro["facts"]["bls_cpi"]={}
        scope={**SCOPE,"locale":"en"}
        self.assertIn("Core macro source coverage: 0/3.",a.deep_research_report(evidence,scope,NOW))

    def test_core05_isolates_read_failure_and_includes_coverage(self):
        def read(name):
            if name=="market":
                raise OSError("private backend failure")
            return {"state":"NO_VERIFIED_OBSERVATION"}
        out=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        self.assertEqual(len(out["evidence"]),4)
        self.assertEqual(out["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
        self.assertNotIn("private backend failure",out["answer"])
        self.assertIn("Alternative assessment: current reasoning unavailable",out["answer"])

    def test_core05b_deep_research_common_identity_conflict_fails_closed(self):
        common={"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"a"*64,
                "artifact_id":"b"*64,"observed_ms":NOW-1000,"available_ms":NOW}
        market={**common,"decision":"WAIT","facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0}}
        memory={**common,"evidence_id":"c"*64,"active_count":3,"missing_hours":0,"quality_claim":"NOT_ESTABLISHED"}
        read=lambda name:{"market":market,"memory":memory}.get(name,{"state":"UNAVAILABLE"})
        result=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        self.assertTrue(all(row["payload"]=={"state":"UNAVAILABLE"} for row in result["evidence"]))
        self.assertIn("0/4 current",result["answer"])
        self.assertNotIn("180 USDT",result["answer"])

    def test_core05b_future_and_stale_market_never_count_as_current(self):
        market={"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"a"*64,
                "artifact_id":"b"*64,"observed_ms":NOW-1000,"available_ms":NOW+1,
                "decision":"WAIT","facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0}}
        read=lambda name:market if name=="market" else {"state":"UNAVAILABLE"}
        result=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        self.assertEqual(result["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
        self.assertNotIn("180 USDT",result["answer"])
        market.update(state="HISTORICAL_STALE",observed_ms=NOW-1000-2*STEP,available_ms=NOW-STEP)
        result=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        self.assertIn("0/4 current, 1 historical, 3 unavailable",result["answer"])
        self.assertIn("Historical snapshot, not current market",result["answer"])
        self.assertEqual(result["quality_claim"],"NOT_ESTABLISHED")

    def test_core05c_manifest_matches_reconciled_evidence(self):
        read=lambda _:{"state":"UNAVAILABLE"}
        result=a.answer("deep research",SCOPE,read,as_of_ms=NOW)
        manifest=result["research"]
        self.assertEqual(manifest["version"],"deep-research-v1")
        self.assertEqual(manifest["symbol"],SCOPE["symbol"])
        self.assertEqual(manifest["as_of_ms"],NOW)
        self.assertEqual(manifest["sections"],[{"tool":row["tool"],"state":row["payload"]["state"]} for row in result["evidence"]])
        self.assertEqual((manifest["observed"],manifest["historical"],manifest["unavailable"]),(0,0,4))
        expected=digest(canonical({"protocol":"deep-research-v1","scope":SCOPE,"as_of_ms":NOW,"evidence":result["evidence"]}))
        self.assertEqual(manifest["evidence_fingerprint"],expected)
        self.assertIn(expected,result["answer"])
        self.assertNotIn("research",a.answer("market",SCOPE,read,as_of_ms=NOW))
        self.assertNotIn("research",a.answer("deep research funding",SCOPE,read,as_of_ms=NOW))

    def test_core06_adaptive_review_routing_and_render(self):
        from veto_research.financial_memory import TERMINAL
        from veto_research.memory_presentation import adaptive_review
        for question in ("review mistakes","adaptive review","разбор ошибок","самопроверка"):
            self.assertIn("memory",a.local_plan(question))
        counts={status:0 for status in TERMINAL}
        checkpoint={"scope":"CHECKPOINT_ONLY","historical_origins_independently_replayed":False,
                    "evidence_id":"a"*64,"observed_ms":NOW-1000,"resolved":[]}
        data={"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"a"*64,
              "artifact_id":"b"*64,"observed_ms":NOW-1000,"available_ms":NOW,
              "active_count":0,"resolved_now":counts,"missing_hours":1,"checkpoint":checkpoint,
              "quality_claim":"NOT_ESTABLISHED",
              "adaptive_review":adaptive_review(checkpoint,counts,1)}
        for locale,expected in (("en","Restore observation coverage"),("ru","Восстановить покрытие")):
            result=a.answer("adaptive review",{**SCOPE,"locale":locale},
                            lambda name:data,as_of_ms=NOW)
            self.assertIn(expected,result["answer"])
            self.assertEqual(result["decision"],"WAIT")
        data["adaptive_review"]["training_performed"]=True
        result=a.answer("adaptive review",SCOPE,lambda name:data,as_of_ms=NOW)
        self.assertEqual(result["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

    def test_local_route(self):
        self.assertEqual(a.local_plan("макро и память"),["macro","memory"])
        self.assertEqual(a.local_plan("unknown"),["market","challenge"])

    def test_core04_cross_market_questions_route_to_challenge(self):
        for question in ("correlation BTC and ETH","межрыночные связи","корреляция BTC и SOL","relative performance"):
            self.assertIn("challenge",a.local_plan(question))
            self.assertIsNotNone(a.CROSS_MARKET_QUESTION.search(question))
        self.assertIsNone(a.CROSS_MARKET_QUESTION.search("what is the price?"))

    def test_core03_local_questions_route_to_existing_tools(self):
        self.assertEqual(a.local_plan("uncertainty and confidence"),["challenge"])
        self.assertEqual(a.local_plan("неопределённость и уверенность"),["challenge"])
        self.assertEqual(a.local_plan("autopsy of rejected hypotheses"),["challenge","memory"])
        self.assertEqual(a.local_plan("разбор опровергнутых гипотез"),["challenge","memory"])

    def test_private_and_sensitive_not_sent(self):
        planner=Mock(return_value=["market"])
        for q in ("my Sentinel watch","api_key=secret"):
            out=a.answer(q,SCOPE,lambda name:{"state":"UNAVAILABLE"},planner=planner)
            self.assertEqual(out["llm_calls_attempted"],0)
            self.assertFalse(out["grants_execution_authority"])
        planner.assert_not_called()

    def test_unavailable_and_fallback(self):
        out=a.answer("market",SCOPE,lambda name:{"state":"UNAVAILABLE"},
            planner=Mock(side_effect=ValueError))
        self.assertEqual(out["mode"],"RULE_BASED_FALLBACK")
        self.assertIn("verified evidence unavailable",out["answer"])
        self.assertEqual(out["decision"],"WAIT")

    def test_planner_rejects_unknown_or_mutating_tool(self):
        for sections in (["submit_order"],["market","market"],["sentinel"],[],["unknown"]):
            response=Mock()
            body={"output":[{"type":"message","content":[
                {"type":"output_text","text":json.dumps({"sections":sections})}]}]}
            response.headers={"content-type":"application/json"}
            response.iter_bytes.return_value=[json.dumps(body).encode()]
            client=Mock()
            client.stream.side_effect=lambda *args,**kwargs: nullcontext(response)
            with self.assertRaises(ValueError):
                a.external_plan(client,"fake","market",SCOPE)

    def test_direct_planner_cannot_select_private_or_unknown_tool(self):
        for plan in (["sentinel"],["submit_order"],["market","market"],None):
            read=Mock(return_value={"state":"UNAVAILABLE"})
            out=a.answer("market",SCOPE,read,planner=Mock(return_value=plan))
            self.assertEqual(out["mode"],"RULE_BASED_FALLBACK")
            read.assert_called_once_with("market")

    def test_malformed_sections_are_isolated(self):
        for invalid in (None,{"state":"OBSERVED","facts":{}},
                        {"state":"OBSERVED","context":mb.scope("BTCUSDT"),"evidence_id":"a"*64},
                        {"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"fake"}):
            out=a.answer("market challenge",SCOPE,
                         lambda name:invalid if name=="market" else {"state":"NO_VERIFIED_OBSERVATION"})
            self.assertEqual(out["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
            self.assertEqual(out["evidence"][1]["payload"],{"state":"NO_VERIFIED_OBSERVATION"})
            self.assertEqual(out["decision"],"WAIT")

    def test_nonfinite_result_and_oversize_are_rejected(self):
        data={"state":"OBSERVED","context":mb.scope("SOLUSDT"),"evidence_id":"a"*64,
              "observed_ms":NOW,"facts":{"close":float("nan"),"return_1h_pct":0,"return_24h_pct":0}}
        for payload in (data,{**data,"facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0},"extra":"x"*(a.MAX_TOOL_BYTES+1)}):
            out=a.answer("market",SCOPE,lambda _:payload)
            self.assertEqual(out["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

    def test_verified_roundtrip_and_tamper(self):
        raw=json.dumps(fixture()).encode()
        b=mb.analyze("SOLUSDT",raw,BASE+80*STEP,NOW-100)
        with TemporaryDirectory() as directory:
            store=FilesystemObjects(directory)
            raw_id=store.put(raw)
            def row(artifact):
                return {"artifact_id":artifact,"raw_sha256":raw_id,
                    "evidence_id":b["evidence"]["id"],"observed_ms":BASE+80*STEP,"available_ms":NOW}
            conn=Mock()
            conn.execute.return_value.fetchone.return_value=row(store.put(canonical(b)))
            observed=a.read_observation(conn,"SOLUSDT",NOW,store)
            data=a.project("market",observed,NOW,store)
            answer=a.render(["market"],[{"tool":"market","payload":data}],False)
            self.assertIn("180 USDT",answer)
            self.assertIn(b["evidence"]["id"],answer)
            b["facts"]["close"]=999
            conn.execute.return_value.fetchone.return_value=row(store.put(canonical(b)))
            with self.assertRaises(ValueError):
                a.read_observation(conn,"SOLUSDT",NOW,store)

    def test_optional_dialogue_hypothesis_book_projection(self):
        from veto_research.hypothesis_book import build
        b=mb.analyze("SOLUSDT",json.dumps(fixture()).encode(),BASE+80*STEP,NOW-100)
        b["hypothesis_book"]=build(b)
        observed={"brief":b,"artifact_id":"a"*64,"available_ms":NOW,"fresh":True}
        with patch.dict("os.environ",{"VETO_DIALOGUE_HYPOTHESIS_BOOK_ENABLED":"false"}):
            self.assertNotIn("hypothesis_book",a.project("challenge",observed,NOW,None))
        with patch.dict("os.environ",{"VETO_DIALOGUE_HYPOTHESIS_BOOK_ENABLED":"true"}):
            self.assertEqual(a.project("challenge",observed,NOW,None)["hypothesis_book"],b["hypothesis_book"])
            altered={**b,"hypothesis_book":{**b["hypothesis_book"],"book_id":"c"*64}}
            self.assertNotIn("hypothesis_book",a.project("challenge",{**observed,"brief":altered},NOW,None))
            legacy={k:v for k,v in b.items() if k!="hypothesis_book"}
            self.assertNotIn("hypothesis_book",a.project("challenge",{**observed,"brief":legacy},NOW,None))
            self.assertNotIn("hypothesis_book",a.project("challenge",{**observed,"available_ms":NOW+1},NOW,None))

    def test_request_loader_once_including_failure(self):
        loader=Mock(return_value=(None,None))
        cache=a.RequestObservation(loader)
        self.assertEqual(cache.get(),(None,None))
        self.assertEqual(cache.get(),(None,None))
        loader.assert_called_once_with()
        broken=Mock(side_effect=OSError)
        cache=a.RequestObservation(broken)
        for _ in range(3):
            with self.assertRaises(ValueError):
                cache.get()
        broken.assert_called_once_with()

    def test_common_storage_read_after_session_exit_and_empty_no_storage(self):
        from contextlib import contextmanager
        from unittest.mock import patch
        conn=Mock()
        active=[]
        @contextmanager
        def session(actor):
            self.assertEqual(actor,"actor")
            active.append(True)
            try:
                yield conn
            finally:
                active.pop()
        def factory():
            self.assertFalse(active)
            return "store"
        conn.execute.return_value.fetchone.return_value=None
        store=Mock(side_effect=factory)
        self.assertEqual(a.load_common_observation(session,"actor","SOLUSDT",NOW,store),(None,None))
        store.assert_not_called()
        conn.execute.return_value.fetchone.return_value={"artifact_id":"a"*64}
        def verify(row,symbol,cutoff,objects):
            self.assertFalse(active)
            self.assertEqual((symbol,cutoff,objects),("SOLUSDT",NOW,"store"))
            return "verified"
        with patch.object(a,"verify_observation",side_effect=verify) as check:
            self.assertEqual(a.load_common_observation(session,"actor","SOLUSDT",NOW,store),("verified","store"))
        check.assert_called_once()
        store.assert_called_once()

    def test_macro_response_boundary_rechecks_capture_and_observation_freshness(self):
        from test_global_context import STAMP, fx

        receipt=a.gc.project("ecb_fx",fx(),STAMP)
        def reply(row,created,original,cutoff):
            payload={"state":"OBSERVED","facts":{"ecb_fx":row},"missing":{},
                     "artifact_id":"a"*64,"snapshot_created_ms":created,
                     "original_cutoff_ms":original,"as_of_ms":cutoff,
                     "context_basis":"REQUEST_SNAPSHOT","causal_attribution":False,
                     "requested_sources":["ecb_fx"]}
            return a.answer("Convert 100 EUR to USD",SCOPE,lambda _:payload,as_of_ms=cutoff)

        # Exact threshold stays eligible; an extra millisecond does not.
        edge=STAMP+2*a.gc.DAY
        self.assertEqual(reply(receipt,STAMP,edge,edge)["evidence"][0]["payload"]["fx_conversion"]["converted_amount"],"111.00")
        for row,created,cutoff in (
            (receipt,STAMP,edge+1),
            (receipt,STAMP-1,STAMP),
            (receipt,STAMP,STAMP+8*a.gc.DAY),
        ):
            with self.subTest(created=created,cutoff=cutoff):
                self.assertEqual(reply(row,created,cutoff,cutoff)["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

        # Fresh captures can still contain old or not-yet-available observations.
        for period in ("2026-11-20","2026-11-29"):
            row=deepcopy(receipt)
            row["observation_period"]=period
            row["evidence_id"]=digest(canonical({k:v for k,v in row.items() if k!="evidence_id"}))
            with self.subTest(period=period):
                self.assertEqual(reply(row,STAMP,STAMP,STAMP)["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

    def test_macro_approval_required_and_single_join(self):
        observation={"brief":{"context":mb.scope("SOLUSDT"),"evidence":{"id":"a"*64,
            "observation_time_ms":NOW-1000,"ingestion_time_ms":NOW-500},
            "global_context":{"artifact_id":"b"*64}},"fresh":True,"artifact_id":"c"*64,"available_ms":NOW}
        store=Mock()
        with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"false"}),patch.object(a.gc,"join") as join:
            self.assertEqual(a.project("macro",observation,NOW,store)["state"],"NOT_CONFIGURED")
            join.assert_not_called()
        result={"artifact_id":"b"*64,"facts":{"bls_cpi":{"values":{"yoy_pct":"5"},"observation_period":"2026-10","evidence_id":"d"*64}},
                "missing":{},"snapshot_created_ms":NOW-800,"original_cutoff_ms":NOW-500,"as_of_ms":NOW}
        with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"true","VETO_SEC_SOURCE_APPROVED":"false"}),patch.object(a.gc,"join",return_value=result) as join:
            self.assertEqual(a.project("macro",observation,NOW,store)["state"],"OBSERVED")
            join.assert_called_once_with(store,"b"*64,as_of_ms=NOW,original_cutoff_ms=NOW-500,include_sec=False)

    def test_native_rates_answer_retains_verified_source_and_reports_an_independent_gap(self):
        from test_global_context import STAMP, cpi, fx, yields

        with TemporaryDirectory() as directory:
            store=FilesystemObjects(directory)
            treasury=a.gc.project("treasury_yields",yields(),STAMP,year=2026)
            inflation=a.gc.project("bls_cpi",cpi(),STAMP)
            ecb=a.gc.project("ecb_fx",fx(),STAMP)
            inflation["values"]["yoy_pct"]="999"
            store.put(yields())
            snapshot=store.put(canonical({"version":a.gc.VERSION,"created_ms":STAMP,
                "facts":{"bls_cpi":inflation,"ecb_fx":ecb,"treasury_yields":treasury}}))
            rows=fixture()
            end=STAMP+STEP
            offset=end-(BASE+80*STEP)
            for row in rows:
                row[0]+=offset
                row[6]+=offset
            raw=json.dumps(rows).encode()
            brief=mb.analyze(SCOPE["symbol"],raw,end,end+100)
            brief["global_context"]={"artifact_id":snapshot}
            index={"artifact_id":store.put(canonical(brief)),"raw_sha256":store.put(raw),
                   "evidence_id":brief["evidence"]["id"],"observed_ms":end,"available_ms":end+200}
            cutoff=end+1000
            observation=a.verify_observation(index,SCOPE["symbol"],cutoff,store)

            with patch.dict("os.environ",{"VETO_GLOBAL_CONTEXT_SOURCE_APPROVED":"true","VETO_SEC_SOURCE_APPROVED":"false"}):
                for question,locale in (("Treasury yield curve","en"),("Доходность облигаций","ru")):
                    with self.subTest(locale=locale):
                        reply=a.answer(question,{**SCOPE,"locale":locale},
                            lambda section:a.project(section,observation,cutoff,store),as_of_ms=cutoff)
                        [item]=reply["evidence"]
                        self.assertEqual(item["tool"],"macro")
                        data=item["payload"]
                        self.assertEqual(data["state"],"OBSERVED")
                        self.assertEqual(data["facts"],{"treasury_yields":treasury})
                        self.assertEqual(data["missing"],{"bls_cpi":"EVIDENCE_REJECTED","ecb_fx":"SOURCE_READ_UNAVAILABLE"})
                        self.assertEqual(data["snapshot_created_ms"],STAMP)
                        self.assertEqual(data["original_cutoff_ms"],end+100)
                        self.assertEqual(data["as_of_ms"],cutoff)
                        self.assertEqual(data["context_basis"],"MARKET_OBSERVATION")
                        self.assertIn("20.0 bps",reply["answer"])
                        self.assertIn(treasury["evidence_id"],reply["answer"])
                        self.assertNotIn("999%",reply["answer"])
                        self.assertFalse(data["causal_attribution"])

                modified=a.project("macro",observation,cutoff,store)
                modified["facts"]["treasury_yields"]["values"]["spread_bps"]="200"
                reply=a.answer("Treasury yield curve",SCOPE,lambda _:modified,as_of_ms=cutoff)
                self.assertEqual(reply["evidence"][0]["payload"],{"state":"UNAVAILABLE"})
                wrong_clock=a.project("macro",observation,cutoff,store)
                wrong_clock["as_of_ms"]+=1
                reply=a.answer("Treasury yield curve",SCOPE,lambda _:wrong_clock,as_of_ms=cutoff)
                self.assertEqual(reply["evidence"][0]["payload"],{"state":"UNAVAILABLE"})

    def test_stale_label(self):
        data={"state":"HISTORICAL_STALE","context":{"instrument":"SOLUSDT"},
            "facts":{"close":180,"return_1h_pct":0,"return_24h_pct":0},"observed_ms":NOW,"evidence_id":"a"*64}
        self.assertIn("Historical snapshot, not current market",a.render(["market"],[{"tool":"market","payload":data}],False))

if __name__=="__main__":
    unittest.main()
