"""Exercise actual routing functions with injected provider; no external calls."""
import ast
import hashlib
from datetime import UTC, datetime
import json
import os
from pathlib import Path
import re
from types import SimpleNamespace
import unittest
from unittest.mock import Mock
from veto_research import cross_market, fx_conversion, market_volatility, global_context as gc

SOURCE=Path(__file__).resolve().parents[1]/'veto_research'/'contextual_agent.py'
SCOPE={'symbol':'BTCUSDT','locale':'en','interval':'1h','mode':'research'}
NOW=1800000000000
NAMES={'VERSION','TOOLS','PUBLIC_TOOLS','SENSITIVE','PATTERNS','PRIVATE_PLANNER_TEXT',
       'CROSS_MARKET_QUESTION','MARKET_CHANGE_QUESTION','MACRO_SNAPSHOT_TOPICS','macro_snapshot_source','macro_snapshot_plan',
       'TREASURY_COMPARISON_QUESTION','CPI_COMPARISON_QUESTION','MACRO_COMPARISON_FIELDS','macro_comparison_source',
       'DEEP_RESEARCH_QUESTION','deep_research_requested',
       'MACRO_SOURCE_LABELS',
       'deep_research_manifest','deep_research_report','_date',
       'split_dialogue_question','matched_sections','dialogue_topic','local_plan','checked_plan','planner_allowed','external_plan','answer'}


def load():
    selected=[]
    for node in ast.parse(SOURCE.read_text()).body:
        name=getattr(node,'name',None)
        if isinstance(node,ast.Assign) and len(node.targets)==1 and isinstance(node.targets[0],ast.Name):
            name=node.targets[0].id
        if name in NAMES: selected.append(node)
    env=dict(globals(),__package__='veto_research',
        canonical=lambda x:json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode(),
        digest=lambda raw:hashlib.sha256(raw).hexdigest(),
        copilot=SimpleNamespace(PROVIDER='https://fixture.invalid/responses',configured_model=lambda:'fixture'),
        mb=SimpleNamespace(now_ms=lambda:NOW),checked_result=lambda n,r,s:r,
        render=lambda sections,evidence,ru,**kwargs:'WAIT')
    exec(compile(ast.Module(body=selected,type_ignores=[]),str(SOURCE),'exec'),env)
    return env


def provider(sections=None):
    client=Mock()
    client.post.return_value.json.return_value={'output':[{'type':'message','content':[
        {'type':'output_text','text':json.dumps({'sections':sections or ['market']})}]}]}
    return client


class PlannerBoundaryTests(unittest.TestCase):
    def setUp(self): self.env=load()

    def test_public_projection(self):
        c=provider(['macro','market']);result=self.env['external_plan'](c,'test','market and macro',dict(SCOPE))
        self.assertEqual(result,['market','macro'])
        sent=json.loads(c.post.call_args.kwargs['json']['input'][0]['content'])
        self.assertEqual(sent,{'question':'market and macro','scope':SCOPE})
        self.assertFalse(c.post.call_args.kwargs['json']['store'])

    def test_extra_or_invalid_scope(self):
        for change in ({'actor':'secret'}, {'symbol':'DOGEUSDT'}, {'locale':'xx'}, {'mode':'live'}, {'interval':'4h'}):
            with self.subTest(change=change):
                c=provider()
                with self.assertRaises(ValueError): self.env['external_plan'](c,'test','market',{**SCOPE,**change})
                c.post.assert_not_called()

    def test_private_routes_rejected_directly(self):
        for question in ('my Sentinel watch','order book','покажи уведомления','открытый интерес'):
            with self.subTest(question=question):
                c=provider()
                with self.assertRaises(ValueError): self.env['external_plan'](c,'test',question,SCOPE)
                c.post.assert_not_called()

    def test_sensitive_patterns(self):
        for question in ('market api_key=secret','market password: secret','market Bearer abc123','my account balance','мой баланс','market user@example.test'):
            with self.subTest(question=question):
                c=provider()
                with self.assertRaises(ValueError): self.env['external_plan'](c,'test',question,SCOPE)
                c.post.assert_not_called()

    def test_question_bounds(self):
        for question in ('','x','x'*1601):
            c=provider()
            with self.assertRaises(ValueError): self.env['external_plan'](c,'test',question,SCOPE)
            c.post.assert_not_called()

    def test_answer_does_not_call_external_for_private_scope(self):
        for scope,question in (({**SCOPE,'actor':'secret'},'market'),(SCOPE,'my account balance'),(SCOPE,'watch market')):
            planner=Mock(return_value=['market'])
            out=self.env['answer'](question,scope,lambda n:{'state':'UNAVAILABLE'},planner=planner,as_of_ms=NOW)
            self.assertEqual(out['llm_calls_attempted'],0)
            self.assertEqual(out['decision'],'WAIT')
            planner.assert_not_called()

    def test_deep_research_never_calls_provider(self):
        planner=Mock(return_value=['market'])
        result=self.env['answer']('deep research',SCOPE,lambda n:{'state':'UNAVAILABLE'},
                                  planner=planner,as_of_ms=NOW)
        planner.assert_not_called()
        self.assertEqual(result['llm_calls_attempted'],0)
        self.assertEqual(result['research']['unavailable'],4)
        self.assertEqual(result['research']['observed'],0)

    def test_previous_close_comparison_routes_locally(self):
        for question, sections in (("What changed since the previous close?", ["market"]),
                                   ("Compare with the last observation and review memory", ["market", "memory"]),
                                   ("Что изменилось с прошлого закрытия?", ["market"])):
            with self.subTest(question=question):
                self.assertEqual(self.env["local_plan"](question), sections)
                self.assertFalse(self.env["planner_allowed"](question, SCOPE))

    def test_standalone_macro_snapshot_is_explicit_and_local(self):
        for question, source in (("Show the latest U.S. CPI","bls_cpi"),
                                 ("ИПЦ США","bls_cpi"),("Курс ЕЦБ EUR/USD","ecb_fx"),
                                 ("Treasury yield curve","treasury_yields"),
                                 ("How has US CPI year-over-year changed?","bls_cpi"),
                                 ("Как изменилась годовая инфляция в США?","bls_cpi"),
                                 ("How has the Treasury 2s10s spread changed?","treasury_yields"),
                                 ("Как изменилась кривая доходности США?","treasury_yields")):
            with self.subTest(question=question):
                self.assertEqual(self.env["macro_snapshot_source"](question),source)
                self.assertEqual(self.env["local_plan"](question),["macro"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for question in ("Treasury curve yesterday","Market price and Treasury yield curve",
                         "EUR/GBP reference rate","How does US CPI affect BTC?"):
            self.assertIsNone(self.env["macro_snapshot_source"](question))

    def test_composed_macro_snapshot_preserves_explicit_scope(self):
        for question,sources,comparisons in (
            ("Compare US CPI and Treasury yield curve",("bls_cpi","treasury_yields"),()),
            ("Покажи ИПЦ США, курс ЕЦБ EUR/USD и кривую доходности США",
             ("bls_cpi","ecb_fx","treasury_yields"),()),
            ("CPI, EUR/USD reference rate, and Treasury yield curve",
             ("bls_cpi","ecb_fx","treasury_yields"),()),
            ("Treasury 2s10s spread change and CPI",("treasury_yields","bls_cpi"),("treasury_yields",)),
            ("US CPI YoY change and Treasury 2s10s spread change",
             ("bls_cpi","treasury_yields"),("bls_cpi","treasury_yields")),
            ("CPI and US CPI",("bls_cpi",),()),
        ):
            with self.subTest(question=question):
                self.assertEqual(self.env["macro_snapshot_plan"](question),(sources,comparisons))
                self.assertEqual(self.env["local_plan"](question),["macro"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for question in ("CPI and BTC price","CPI and explain which way NVDA will move",
                         "compare EUR/GBP and Treasury yield curve","CPI and Treasury yield curve yesterday",
                         "US CPI month-over-month change"):
            with self.subTest(question=question):
                self.assertEqual(self.env["macro_snapshot_plan"](question),((),()))

    def test_ecb_reference_conversion_is_parsed_before_macro_clause_separators(self):
        for question,amount,source,target in (
            ("Convert 1 250.50 EUR to USD","1250.50","EUR","USD"),
            ("Переведи 1 250,50 EUR в USD","1250.50","EUR","USD"),
            ("Сколько будет 100 USD в EUR?","100","USD","EUR"),
            ("How much is 100 EUR in USD?","100","EUR","USD"),
            ("-0.50 eur into usd","-0.50","EUR","USD"),
            ("Convert 100 euros to US dollars","100","EUR","USD"),
            ("How much is 100 U.S. dollars in euros?","100","USD","EUR"),
            ("Сколько будет 100 евро в долларах США?","100","EUR","USD"),
            ("Переведи 1 250,50 долларов США в евро","1250.50","USD","EUR"),
            ("1 US dollar to euro","1","USD","EUR"),
        ):
            with self.subTest(question=question):
                request=fx_conversion.request(question)
                self.assertEqual((str(request.amount),request.source,request.target),(amount,source,target))
                self.assertIsNone(request.reason)
                self.assertEqual(self.env["macro_snapshot_plan"](question),(("ecb_fx",),()))
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for question,reason in (
            ("Convert 1,000 EUR to USD","INVALID_AMOUNT"),
            ("Convert 1.234,56 EUR to USD","INVALID_AMOUNT"),
            ("Convert 1e3 EUR to USD","INVALID_AMOUNT"),
            ("Convert 100 GBP to USD","UNSUPPORTED_PAIR"),
            ("Convert 100 GBP to JPY","UNSUPPORTED_PAIR"),
            ("100 BTC in ETH","UNSUPPORTED_PAIR"),
            ("Convert 100 EUR to USD at 1.10","INVALID_REQUEST"),
            ("100 USD in EUR tomorrow","INVALID_REQUEST"),
            ("Convert 100 dollars to euros","INVALID_REQUEST"),
            ("Convert 100 euros to dollars","INVALID_REQUEST"),
            ("Convert 100 euros to US dollars tomorrow","INVALID_REQUEST"),
        ):
            with self.subTest(question=question):
                self.assertEqual(fx_conversion.request(question).reason,reason)
                self.assertEqual(self.env["local_plan"](question),["macro"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for ordinary in ("Convert this PDF to TXT","Сколько изменилась волатильность?","EUR/USD reference rate"):
            self.assertIsNone(fx_conversion.request(ordinary))
        for ordinary in ("Convert 100 bps to pct","What is 100 bps in pct?",
                         "Переведи 100 bps в pct","100 kgm to lbs","100 day in yrx"):
            with self.subTest(question=ordinary):
                self.assertIsNone(fx_conversion.request(ordinary))
                self.assertEqual(self.env["macro_snapshot_plan"](ordinary),((),()))
        combined="Previous question / Предыдущий вопрос: Convert 100 EUR to USD\nCurrent question / Текущий вопрос: Why?"
        self.assertEqual(self.env["dialogue_topic"](combined),("Why?",[]))
        self.assertFalse(self.env["planner_allowed"](combined,SCOPE))

    def test_scoped_correlation_stays_local(self):
        for question,expected in (
            ("What is the correlation between BTC and ETH over 48h?",("ETHUSDT",48,None)),
            ("Какая корреляция между ETH и BTC за последние 48 часов?",("ETHUSDT",48,None)),
            ("Correlation with ETH",("ETHUSDT",24,None)),
            ("Correlation BTCUSDT and ETHUSDT over 24 hours",("ETHUSDT",24,None)),
            ("Correlation ETH and SOL", (None,None,"ANCHOR_MISMATCH")),
            ("Correlation BTC and NVDA",(None,None,"UNSUPPORTED_PAIR")),
            ("Correlation BTC and BTC",(None,None,"UNSUPPORTED_PAIR")),
            ("Correlation BTC/USD and ETH",(None,None,"UNSUPPORTED_PAIR")),
            ("Correlation BTC and ETH for 72h",(None,None,"UNSUPPORTED_WINDOW")),
            ("Correlation BTC and ETH yesterday",(None,None,"UNRECOGNIZED_SCOPE")),
        ):
            with self.subTest(question=question):
                self.assertEqual(cross_market.comparison_request(question,SCOPE["symbol"]),("correlation",*expected))
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        self.assertIsNone(cross_market.comparison_request("Compare cross-market correlation",SCOPE["symbol"]))

    def test_scoped_relative_performance_resolves_the_active_pair(self):
        for question,expected in (
            ("Compare returns for BTC and ETH over 48 hours",("ETHUSDT",48,None)),
            ("Сравни доходность ETH и BTC за 24 часа",("ETHUSDT",24,None)),
            ("Relative performance of BTC vs. SOL",("SOLUSDT",24,None)),
            ("Compare returns for BTC and NVDA",(None,None,"UNSUPPORTED_PAIR")),
            ("Compare returns for ETH and SOL",(None,None,"ANCHOR_MISMATCH")),
            ("Compare returns for BTC and ETH over 72h",(None,None,"UNSUPPORTED_WINDOW")),
        ):
            with self.subTest(question=question):
                self.assertEqual(cross_market.comparison_request(question,SCOPE["symbol"]),
                                 ("relative_performance",*expected))
                self.assertEqual(self.env["local_plan"](question),["challenge"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for question in ("Show returns for BTC over 24h","relative performance","What drove US CPI?"):
            self.assertIsNone(cross_market.comparison_request(question,SCOPE["symbol"]))
        combined="Previous question / Предыдущий вопрос: Market price\nCurrent question / Текущий вопрос: "
        combined+="Сравни доходность BTC и SOL за 48 часов"
        self.assertEqual(self.env["local_plan"](combined),["challenge"])

    def test_realized_volatility_resolves_scope_before_planning(self):
        for question, expected in (
            ("Show realized volatility for BTC over the last 24 hours", (False,None)),
            ("Какая волатильность BTC за последние 24 часа?", (False,None)),
            ("How has realized volatility changed?", (True,None)),
            ("How has BTC realized volatility changed?", (True,None)),
            ("Как изменилась волатильность BTC?", (True,None)),
            ("Realized volatility BTC over 48h", (False,"UNSUPPORTED_WINDOW")),
            ("Implied volatility for BTC", (False,"UNSUPPORTED_METHOD")),
            ("Volatility for ETH", (False,"INSTRUMENT_MISMATCH")),
        ):
            with self.subTest(question=question):
                self.assertEqual(market_volatility.request(question,SCOPE["symbol"]),(*expected,False))
                self.assertEqual(self.env["local_plan"](question),["market"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        for question in ("What is volatility?", "Volatility regime", "CPI and volatility"):
            self.assertIsNone(market_volatility.request(question,SCOPE["symbol"]))

    def test_combined_return_and_volatility_are_planned_as_one_market_read(self):
        for question, expected in (
            ("What were the return and realized volatility for BTC over the last 24 hours?", (False,None,True)),
            ("Покажи доходность и реализованную волатильность BTC за 24 часа", (False,None,True)),
            ("Show volatility and returns for BTC", (False,None,True)),
            ("How have BTC returns and volatility changed?", (True,None,True)),
            ("Как изменились волатильность и доходность BTC?", (True,None,True)),
            ("Return and implied volatility for BTC", (False,"UNSUPPORTED_METHOD",True)),
            ("Доходность и волатильность BTC за 48 часов", (False,"UNSUPPORTED_WINDOW",True)),
            ("Show return and volatility for ETH", (False,"INSTRUMENT_MISMATCH",True)),
            ("Show return and volatility for BTC and ETH", (False,"UNRECOGNIZED_SCOPE",True)),
        ):
            with self.subTest(question=question):
                self.assertEqual(market_volatility.request(question,SCOPE["symbol"]),expected)
                self.assertEqual(self.env["local_plan"](question),["market"])
                self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        self.assertIsNone(market_volatility.request("CPI and volatility and returns",SCOPE["symbol"]))

    def test_followup_research_mode_is_current_turn_only(self):
        prefix="Previous question / Предыдущий вопрос: "
        sep="\nCurrent question / Текущий вопрос: "
        for locale,deep,ordinary in (("en","Deep research on BTC","What changed in the market?"),
                                      ("ru","Глубокое исследование BTC","Что изменилось на рынке?")):
            scope={**SCOPE,"locale":locale}
            combined=prefix+deep+sep+ordinary
            out=self.env["answer"](combined,scope,lambda n:{"state":"UNAVAILABLE"},as_of_ms=NOW)
            self.assertNotIn("research",out)
            out=self.env["answer"](prefix+ordinary+sep+deep,scope,lambda n:{"state":"UNAVAILABLE"},as_of_ms=NOW)
            self.assertEqual(out["research"]["unavailable"],4)

    def test_followup_never_bypasses_full_input_admission(self):
        prefix="Previous question / Предыдущий вопрос: "
        sep="\nCurrent question / Текущий вопрос: "
        for previous in ("market api_key=secret","my account balance","order book"):
            self.assertFalse(self.env["deep_research_requested"](prefix+previous+sep+"Deep research",SCOPE))

    def test_current_topic_has_priority_without_transport_label_artifacts(self):
        prefix="Previous question / Предыдущий вопрос: "
        sep="\nCurrent question / Текущий вопрос: "
        for previous,current,expected in (
            ("market price","What about inflation?",["macro"]),
            ("market price","Why?",["market"]),
            ("inflation","Проверь гипотезу",["challenge"]),
            ("макроэкономика","А подробнее?",["macro"]),
            ("market price","Что с финансовой памятью?",["memory"]),
            ("Hello","Why?",["market","challenge"]),
        ):
            with self.subTest(current=current):
                self.assertEqual(self.env["local_plan"](prefix+previous+sep+current),expected)

    def test_cross_market_context_follows_resolved_topic(self):
        prefix="Previous question / Предыдущий вопрос: "
        sep="\nCurrent question / Текущий вопрос: "
        for previous,current,expected in (
            ("Compare cross-market correlation", "Check this risk hypothesis", False),
            ("Межрыночная корреляция", "Проверь риск сценария", False),
            ("Compare cross-market correlation", "Why?", True),
            ("Проверь риск сценария", "Какая межрыночная корреляция?", True),
        ):
            with self.subTest(current=current):
                topic,sections=self.env["dialogue_topic"](prefix+previous+sep+current)
                self.assertIn("challenge",sections)
                self.assertEqual(bool(self.env["CROSS_MARKET_QUESTION"].search(topic)),expected)

    def test_focus_does_not_weaken_private_planner_boundary(self):
        question="Previous question / Предыдущий вопрос: order book\nCurrent question / Текущий вопрос: inflation"
        self.assertEqual(self.env["local_plan"](question),["macro"])
        self.assertFalse(self.env["planner_allowed"](question,SCOPE))
        planner=Mock(return_value=["macro"])
        self.env["answer"](question,SCOPE,lambda n:{"state":"UNAVAILABLE"},planner=planner,as_of_ms=NOW)
        planner.assert_not_called()

    def test_external_failure_stays_rule_based(self):
        out=self.env['answer']('market',SCOPE,lambda n:{'state':'UNAVAILABLE'},planner=Mock(return_value=['sentinel']),as_of_ms=NOW)
        self.assertEqual(out['mode'],'RULE_BASED_FALLBACK')
        self.assertEqual(out['llm_calls_attempted'],1)
        self.assertFalse(out['grants_execution_authority'])


if __name__=='__main__': unittest.main()
