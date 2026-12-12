"""Private operator API. The Charts server asserts the verified user identity."""
from dataclasses import asdict
from datetime import datetime
from hmac import compare_digest
import os
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, Request
import httpx
from pydantic import BaseModel, ConfigDict, Field

from . import copilot, db, market_brief, scenario_sentinel, contextual_agent, observatory, chart_integration
from .model_development import model_lab_snapshot
from .study import Protocol
from .worker import VERSION_BY_JOB

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def operator(authorization: Annotated[list[str] | None, Header()] = None,
             x_veto_actor: Annotated[list[str] | None, Header()] = None) -> UUID:
    token = os.getenv("VETO_RESEARCH_GATEWAY_TOKEN", "")
    # Reject ambiguous credentials before consulting any actor-scoped data.
    if (len(token) < 48 or not authorization or len(authorization) != 1
            or not x_veto_actor or len(x_veto_actor) != 1
            or not compare_digest(authorization[0].encode(), f"Bearer {token}".encode())):
        raise HTTPException(404, "NOT_FOUND")
    try:
        actor = UUID(x_veto_actor[0])
        if actor.int == 0 or str(actor) != x_veto_actor[0].lower():
            raise ValueError("Invalid actor")
        return actor
    except ValueError:
        raise HTTPException(404, "NOT_FOUND") from None


Actor = Annotated[UUID, Depends(operator)]


class Context(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: Literal["BTCUSDT","ETHUSDT"]
    interval: Literal["15m","1h","4h"]
    mode: Literal["paper","live","research"]
    locale: Literal["ru","en"]


class PaperReceipt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    verdict: Literal["WAIT","NO_TRADE"]
    reason_code: Annotated[str,Field(pattern="^[A-Z0-9_]{2,64}$")]
    observed_at: datetime
    available_at: datetime
    evidence_hash: Annotated[str,Field(pattern="^[a-f0-9]{64}$")]


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")
    context: Context
    question: Annotated[str,Field(min_length=3,max_length=1600)]
    paper_receipts: Annotated[list[PaperReceipt],Field(max_length=6)] = Field(default_factory=list)


class JobRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    dataset_id: Annotated[str,Field(pattern="^[a-f0-9]{64}$")]
    kind: Literal["wait_study","outcome_challenger"]
    request_key: UUID
    hypothesis: Annotated[str,Field(min_length=12,max_length=320)]
    confirmed: Literal[True]


@app.get("/health")
def health():
    try:
        with db.session() as conn:
            conn.execute("select 1 from genesis.datasets limit 1")
    except Exception:
        raise HTTPException(503,"DATABASE_UNAVAILABLE") from None
    return {"status":"ok","ai_enabled": bool(copilot.active_provider())}


@app.get("/v1/workspace")
def workspace(actor: Actor):
    with db.session(actor) as conn:
        manifests=conn.execute("""
            select id,manifest->>'symbol' as symbol,manifest->>'market' as market,
              manifest->>'interval' as interval,manifest->'start_ms' as start_ms,manifest->'end_ms' as end_ms
            from genesis.datasets order by created_at desc limit 40
        """).fetchall()
        jobs=conn.execute("""
            select id,kind,status,specification,created_at,evidence,failure_code from genesis.research_jobs
            order by created_at desc limit 20
        """).fetchall()
    return {"datasets":manifests,"jobs":jobs}


@app.get("/v1/model-lab")
def model_lab(actor: Actor):
    # Uses the same verified operator principal and actor-scoped Genesis RLS
    # as the existing workspace. Read-only: no training, promotion or orders.
    with db.session(actor) as conn:
        return model_lab_snapshot(conn)


@app.post("/v1/research/jobs",status_code=202)
def create_job(request: JobRequest, actor: Actor):
    try:
        with db.session(actor) as conn:
            return db.request_job(conn,actor,request.dataset_id,request.kind,str(request.request_key),
                                  {"hypothesis":request.hypothesis,"protocol":asdict(Protocol())},
                                  VERSION_BY_JOB[request.kind])
    except OverflowError:
        raise HTTPException(429,"RESEARCH_QUOTA") from None
    except ValueError:
        raise HTTPException(409,"DATASET_OR_REQUEST_CONFLICT") from None


@app.post("/v1/copilot")
def ask(question: Question, actor: Actor):
    key=copilot.active_provider()
    if not key:
        raise HTTPException(503,"AI_PROVIDER_NOT_CONFIGURED")
    with db.session(actor) as conn:
        if not db.quota(conn,actor,"copilot",30):
            raise HTTPException(429,"AI_QUOTA")
    context=question.context.model_dump()
    def read_tool(name):
        with db.session(actor) as conn:
            result=copilot.tool_result(conn,name,context)
        if name=="decision_memory" and context["mode"]=="paper" and question.paper_receipts:
            result["charts_paper_receipts"]=[row.model_dump(mode="json") for row in question.paper_receipts]
            result["state"]="OBSERVED"
        return result
    try:
        with httpx.Client(timeout=httpx.Timeout(15),follow_redirects=False,trust_env=False) as client:
            return copilot.answer_copilot(client,key,question.question,context,read_tool)
    except (httpx.HTTPError,ValueError,KeyError):
        raise HTTPException(503,"AI_OR_EVIDENCE_UNAVAILABLE") from None


@app.get("/v1/market-brief")
def market_brief_live(actor: Actor, symbol: Literal["BTCUSDT", "ETHUSDT", "SOLUSDT"]):
    # Existing private operator boundary. No public proxy, persistence or LLM.
    if os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        raise HTTPException(503, "MARKET_BRIEF_NOT_CONFIGURED")
    with db.session(actor) as conn:
        if not db.quota(conn, actor, "copilot", 30):
            raise HTTPException(429, "AI_QUOTA")
    try:
        with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
            result=market_brief.run(symbol, client=client)
        try:
            from .microstructure_context import configured
            result["microstructure_context"]=configured(symbol,market_brief.now_ms())
        except Exception:
            # Optional snapshot failure must not suppress the verified base brief.
            result["microstructure_context"]=None
        from .cross_market_context import configured as cross_market
        try:
            result["cross_market_context"]=cross_market(db.session,actor,symbol,
                result["evidence"]["observation_time_ms"],market_brief.now_ms())
        except Exception:
            # Optional archived analytics must not suppress the current brief.
            result["cross_market_context"]=None
        from .financial_reasoning import synthesize
        try:
            from .reasoning_context import inventory
            reasoning=synthesize(result,market_brief.now_ms())
            reasoning["supplemental_context"]=inventory(result,reasoning)
            result["financial_reasoning"]=reasoning
        except (ValueError,TypeError,KeyError,ArithmeticError):
            result["financial_reasoning"]=None
        return result
    except (httpx.HTTPError, ValueError, TypeError, KeyError, ArithmeticError):
        raise HTTPException(503, "MARKET_EVIDENCE_UNAVAILABLE") from None


@app.get("/v1/hypothesis-outcome")
def hypothesis_outcome(actor: Actor, symbol: Literal["BTCUSDT", "ETHUSDT", "SOLUSDT"]):
    from .hypothesis_archive import configured
    with db.session(actor) as conn:
        if not db.quota(conn, actor, "copilot", 30):
            raise HTTPException(429, "AI_QUOTA")
    return configured(db.session, actor, symbol, market_brief.now_ms())


class MicrostructureRefreshRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    symbol: Literal["BTCUSDT","ETHUSDT","SOLUSDT"]
    source: Literal["depth","open_interest","funding"]


@app.post("/v1/microstructure/refresh")
def microstructure_refresh(request: MicrostructureRefreshRequest, actor: Actor):
    from . import microstructure as m, microstructure_refresh as r
    from .liquidity import analyze
    from .microstructure_context import previous_delta
    if not r.allowed(request.source,request.symbol):
        raise HTTPException(503,"MICROSTRUCTURE_REFRESH_NOT_CONFIGURED")
    with db.session(actor) as conn:
        if not db.quota(conn,actor,"copilot",30):
            raise HTTPException(429,"AI_QUOTA")
    try:
        with httpx.Client(timeout=8,follow_redirects=False,trust_env=False) as client:
            return r.refresh(request.source,request.symbol,client,capture=m.capture,
                             project=m.project,clock=market_brief.now_ms,liquidity=analyze,previous_delta=previous_delta)
    except (httpx.HTTPError,ValueError,TypeError,KeyError,ArithmeticError):
        raise HTTPException(503,"MICROSTRUCTURE_UNAVAILABLE") from None


class SentinelCreate(BaseModel):
    model_config=ConfigDict(extra="forbid")
    request_key: UUID
    symbol: Literal["BTCUSDT","ETHUSDT","SOLUSDT"]
    direction: Literal["UP","DOWN"]
    confirmation: Annotated[float,Field(strict=True,gt=0,le=1e12,allow_inf_nan=False)]
    invalidation: Annotated[float,Field(strict=True,gt=0,le=1e12,allow_inf_nan=False)]
    hours: Annotated[int,Field(strict=True,ge=1,le=24)]
    anchor_evidence_id: Annotated[str,Field(pattern="^[a-f0-9]{64}$")]


class SentinelCancel(BaseModel):
    model_config=ConfigDict(extra="forbid")
    watch_id: UUID


def sentinel_gate():
    if not scenario_sentinel.monitoring_configured():
        raise HTTPException(503,"SENTINEL_NOT_CONFIGURED")


@app.get("/v1/sentinel")
def sentinel_list(actor: Actor, symbol: Literal["BTCUSDT","ETHUSDT","SOLUSDT"]="BTCUSDT"):
    # Reading and cancelling existing watches remain possible when new monitoring is disabled.
    monitoring=scenario_sentinel.monitoring_configured()
    try:
        with db.session(actor) as conn:
            rows=scenario_sentinel.list_watches(conn,actor,symbol)
            anchor=conn.execute("""select symbol,observed_ms,evidence_id,close_price
                from genesis.ai_sentinel_anchors where symbol=%s
                order by observed_ms desc limit 1""",(symbol,)).fetchone()
        now=market_brief.now_ms()
        return {"version":scenario_sentinel.VERSION,
                "watches":[scenario_sentinel.presentation(row,now,monitoring_enabled=monitoring) for row in rows],
                "anchor":anchor if monitoring else None,"monitoring_enabled":monitoring,
                "now_ms":now,"delivery":"IN_APP_READ_ONLY"}
    except Exception:
        raise HTTPException(503,"SENTINEL_UNAVAILABLE") from None


@app.post("/v1/sentinel/create",status_code=201)
def sentinel_create(request: SentinelCreate,actor: Actor):
    sentinel_gate()
    try:
        with db.session(actor) as conn:
            return scenario_sentinel.create(conn,actor,request.request_key,request.symbol,
                request.direction,request.confirmation,request.invalidation,
                request.hours,request.anchor_evidence_id)
    except OverflowError:
        raise HTTPException(429,"WATCH_LIMIT") from None
    except ValueError:
        raise HTTPException(409,"WATCH_ANCHOR_OR_RULE_CONFLICT") from None
    except Exception:
        raise HTTPException(503,"SENTINEL_UNAVAILABLE") from None


@app.post("/v1/sentinel/cancel")
def sentinel_cancel(request: SentinelCancel,actor: Actor):
    try:
        with db.session(actor) as conn:
            row=scenario_sentinel.cancel(conn,actor,request.watch_id)
    except OverflowError:
        raise HTTPException(429,"WATCH_LIMIT") from None
    except Exception:
        raise HTTPException(503,"SENTINEL_UNAVAILABLE") from None
    if row is None:
        raise HTTPException(404,"NOT_FOUND")
    return row


class ContextualQuestion(BaseModel):
    model_config=ConfigDict(extra="forbid")
    symbol: Literal["BTCUSDT","ETHUSDT","SOLUSDT"]
    locale: Literal["ru","en"]
    question: Annotated[str,Field(min_length=3,max_length=1600)]
    external_planner: Annotated[bool,Field(strict=True)]=False


@app.post("/v1/contextual-agent")
def contextual_ask(request:ContextualQuestion,actor:Actor):
    from .cross_market import comparison_request
    from .market_volatility import request as volatility_request

    if not contextual_agent.enabled():
        raise HTTPException(503,"CONTEXTUAL_AGENT_NOT_CONFIGURED")
    if contextual_agent.SENSITIVE.search(request.question):
        raise HTTPException(400,"SENSITIVE_INPUT")
    scope={"symbol":request.symbol,"locale":request.locale,"interval":"1h","mode":"research"}
    reason=contextual_agent.native_admission(request.question,scope)
    if reason is not None:
        raise HTTPException(400,reason)
    with db.session(actor) as conn:
        if not db.quota(conn,actor,"copilot",30):
            raise HTTPException(429,"AI_QUOTA")
    cutoff=market_brief.now_ms()
    topic,_=contextual_agent.dialogue_topic(request.question)
    comparison=comparison_request(topic,request.symbol)
    volatility=volatility_request(topic,request.symbol)
    macro_sources,macro_comparisons=contextual_agent.macro_snapshot_plan(topic)
    cached=contextual_agent.RequestObservation(
        lambda: contextual_agent.load_common_observation(db.session,actor,request.symbol,cutoff))
    def read_tool(name):
        if name=="macro" and macro_sources:
            return contextual_agent.project_macro_snapshot(macro_sources,cutoff,comparisons=macro_comparisons)
        if name=="microstructure":
            from .microstructure_context import configured
            context=configured(request.symbol,market_brief.now_ms())
            return {"state":"OBSERVED","context":context} if context["facts"] else {"state":"NO_MICROSTRUCTURE"}
        if name=="sentinel":
            with db.session(actor) as conn:
                return contextual_agent.private_watches(conn,actor,request.symbol,cutoff)
        observation,objects=cached.get()
        if (name=="challenge" and observation and observation["fresh"]
                and (comparison or contextual_agent.CROSS_MARKET_QUESTION.search(topic))):
            from .cross_market_context import configured as cross_market
            cross_context={}
            try:
                cross_context=cross_market(db.session,actor,request.symbol,
                    observation["brief"]["evidence"]["observation_time_ms"],cutoff,
                    **({"peer":comparison.peer} if comparison else {}))
            except Exception:
                pass  # Optional context failure never suppresses the verified base.
            return contextual_agent.project(name,observation,cutoff,objects,cross_context=cross_context)
        result=contextual_agent.project(name,observation,cutoff,objects)
        if name=="market" and observation and contextual_agent.MARKET_CHANGE_QUESTION.search(topic):
            from .market_evolution import configured as compare_previous
            result["observation_comparison"]=compare_previous(db.session,actor,result,objects)
        return result
    key=copilot.active_provider() if not (macro_sources or comparison or volatility) and request.external_planner and os.getenv("VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED")=="true" else None
    if not key:
        return observatory.capture_agent(actor,contextual_agent.answer(request.question,scope,read_tool,as_of_ms=cutoff))
    with httpx.Client(timeout=12,follow_redirects=False,trust_env=False) as client:
        return observatory.capture_agent(actor,contextual_agent.answer(request.question,scope,read_tool,
            planner=lambda question,public_scope: contextual_agent.external_plan(client,key,question,public_scope),as_of_ms=cutoff))


@app.get("/v1/observatory")
def observatory_view(actor:Actor):
    if not observatory.enabled():
        raise HTTPException(503,"OBSERVATORY_NOT_CONFIGURED")
    return observatory.snapshot(actor)


class ChartIntelligenceRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")
    version: Literal["chart-intelligence-v1"]
    request_id: Annotated[str,Field(pattern="^[A-Za-z0-9_-]{1,80}$")]
    venue: Literal["hyperliquid","binance","binance_us"]
    market_type: Literal["spot","perp"]
    instrument: Annotated[str,Field(pattern="^[A-Za-z0-9_@:/.-]{1,64}$")]
    base: Annotated[str,Field(pattern="^[A-Za-z0-9_.-]{1,32}$")]
    quote: Annotated[str,Field(pattern="^[A-Z0-9]{1,12}$")]
    timeframe: Literal["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"]
    anchor_close_ms: Annotated[int,Field(strict=True,ge=1000000000000,le=4102444800000)]
    replay: Annotated[bool,Field(strict=True)]
    intent: Literal["EXACT","REFERENCE"]


@app.post("/v1/chart-intelligence")
def chart_intelligence(request:ChartIntelligenceRequest,actor:Actor):
    if not chart_integration.enabled():
        raise HTTPException(503,"CHART_INTELLIGENCE_NOT_CONFIGURED")
    with db.session(actor) as conn:
        if not db.quota(conn,actor,"copilot",30):
            raise HTTPException(429,"AI_QUOTA")
    def read(symbol,now):
        observation,_=contextual_agent.load_common_observation(db.session,actor,symbol,now)
        return observation
    return chart_integration.build(request.model_dump(),market_brief.now_ms(),read)


class CouncilObservation(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    id: Literal["MACRO", "RATES", "FX", "SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN", "CRYPTO_CLOSE", "CRYPTO_RETURN20", "CRYPTO_VOL20", "RISK_CORRELATION20", "RISK_DRAWDOWN20", "RISK_STRESS", "RISK_CONCENTRATION", "ENERGY_SPOT", "ENERGY_RETURN20", "ENERGY_RANGE20", "EQUITY_CLOSE", "EQUITY_RETURN20", "EQUITY_DRAWDOWN20"]
    status: Literal["OBSERVED", "UNAVAILABLE"]
    source: Annotated[str, Field(max_length=40)]
    sourceUrl: Annotated[str, Field(max_length=240)] | None
    period: Annotated[str, Field(max_length=19)] | None
    retrievedAt: Annotated[str, Field(max_length=40)] | None
    value: float | None
    unit: Annotated[str, Field(max_length=32)] | None
    detail: Annotated[str, Field(max_length=96)] | None


class CouncilHeadline(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: Annotated[str, Field(pattern="^GEO_[1-6]$")]
    title: Annotated[str, Field(min_length=8, max_length=210)]
    source: Annotated[str, Field(min_length=3, max_length=253)]
    url: Annotated[str, Field(max_length=512)]
    observedAt: Annotated[str, Field(max_length=40)]
    clock: Literal["PUBLISHER_PUBLISHED", "INDEX_FIRST_SEEN"]


class CouncilGeopolitics(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["NOT_REQUESTED", "UNAVAILABLE", "EMPTY", "OBSERVED"]
    headlines: Annotated[list[CouncilHeadline], Field(max_length=6)]


class CouncilRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    locale: Literal["en", "ru"]
    # Full scope: macro/rates/FX + SEC + crypto + portfolio risk + energy + equities.
    observations: Annotated[list[CouncilObservation], Field(min_length=3, max_length=19)]
    geopolitics: CouncilGeopolitics = Field(default_factory=lambda: CouncilGeopolitics(status="NOT_REQUESTED", headlines=[]))
    request_key: UUID | None = None
    scope_hash: Annotated[str, Field(pattern="^[a-f0-9]{64}$")] | None = None


@app.post("/v1/global-council")
def global_council(request: CouncilRequest, actor: Actor):
    from .research_council import run_council, council_roles
    key = copilot.active_provider()
    if os.getenv("VETO_GLOBAL_COUNCIL_ENABLED") != "true" or not key:
        raise HTTPException(503, "COUNCIL_NOT_CONFIGURED")
    rows = [r.model_dump() for r in request.observations]
    base_ids = ["MACRO", "RATES", "FX"]
    sec_ids = ["SEC_REVENUE", "SEC_OP_MARGIN", "SEC_FCF_MARGIN"]
    crypto_ids = ["CRYPTO_CLOSE", "CRYPTO_RETURN20", "CRYPTO_VOL20"]
    risk_ids = ["RISK_CORRELATION20", "RISK_DRAWDOWN20", "RISK_STRESS", "RISK_CONCENTRATION"]
    energy_ids = ["ENERGY_SPOT", "ENERGY_RETURN20", "ENERGY_RANGE20"]
    layouts = (base_ids, base_ids + sec_ids, base_ids + crypto_ids, base_ids + sec_ids + crypto_ids, base_ids + crypto_ids + risk_ids, base_ids + sec_ids + crypto_ids + risk_ids)
    equity_ids = ["EQUITY_CLOSE", "EQUITY_RETURN20", "EQUITY_DRAWDOWN20"]
    layouts = (*layouts, *(layout + energy_ids for layout in layouts))
    if [r["id"] for r in rows] not in (*layouts, *(layout + equity_ids for layout in layouts)):
        raise HTTPException(400, "INVALID_COUNCIL_EVIDENCE")
    from urllib.parse import urlsplit
    hosts = {"MACRO": "data.worldbank.org", "RATES": "home.treasury.gov", "FX": "data.ecb.europa.eu",
             **{name: "www.sec.gov" for name in sec_ids}, **{name: "fred.stlouisfed.org" for name in energy_ids}, **{name: "twelvedata.com" for name in equity_ids}}
    for r in rows:
        if r["status"] == "OBSERVED":
            url = urlsplit(r["sourceUrl"] or "")
            if url.scheme != "https" or url.netloc not in ({"docs.kraken.com", "docs.cdp.coinbase.com"} if r["id"] in crypto_ids + risk_ids else {hosts[r["id"]]}) or r["value"] is None or not r["period"] or not r["retrievedAt"]:
                raise HTTPException(400, "INVALID_COUNCIL_EVIDENCE")
        elif any(r[field] is not None for field in ("sourceUrl", "period", "retrievedAt", "value", "unit", "detail")):
            raise HTTPException(400, "INVALID_COUNCIL_EVIDENCE")
    sec_rows = [r for r in rows if r["id"] in sec_ids and r["status"] == "OBSERVED"]
    if sec_rows and (len({(r["sourceUrl"], r["period"], r["detail"]) for r in sec_rows}) != 1 or
                     any(not (r["sourceUrl"] or "").startswith("https://www.sec.gov/Archives/edgar/data/") for r in sec_rows)):
        raise HTTPException(400, "INVALID_SEC_PROVENANCE")
    crypto_rows = [r for r in rows if r["id"] in crypto_ids and r["status"] == "OBSERVED"]
    if crypto_rows and (len({(r["source"], r["sourceUrl"], r["period"], r["detail"]) for r in crypto_rows}) != 1 or
                        any((r["source"], urlsplit(r["sourceUrl"]).netloc) not in
                            {("Kraken Spot", "docs.kraken.com"), ("Coinbase Exchange Spot", "docs.cdp.coinbase.com")}
                            for r in crypto_rows)):
        raise HTTPException(400, "INVALID_CRYPTO_PROVENANCE")
    risk_rows = [r for r in rows if r["id"] in risk_ids and r["status"] == "OBSERVED"]
    if risk_rows and (not crypto_rows or len({(r["source"], r["sourceUrl"], r["period"], r["detail"]) for r in risk_rows}) != 1 or
                      any((r["source"], r["sourceUrl"], r["period"]) != (crypto_rows[0]["source"], crypto_rows[0]["sourceUrl"], crypto_rows[0]["period"]) for r in risk_rows)):
        raise HTTPException(400, "INVALID_RISK_PROVENANCE")
    energy_rows = [r for r in rows if r["id"] in energy_ids and r["status"] == "OBSERVED"]
    energy_urls = {"WTI": "DCOILWTICO", "BRENT": "DCOILBRENTEU", "NATGAS": "DHHNGSP"}
    if energy_rows and (len({(r["sourceUrl"], r["period"]) for r in energy_rows}) != 1 or
                        any(r["source"] != "EIA via FRED" or
                            not any((r["detail"] or "").split(" · ")[0] == symbol and
                                    r["sourceUrl"] == "https://fred.stlouisfed.org/series/" + series
                                    for symbol, series in energy_urls.items()) for r in energy_rows)):
        raise HTTPException(400, "INVALID_ENERGY_PROVENANCE")
    equity_rows = [r for r in rows if r["id"] in equity_ids and r["status"] == "OBSERVED"]
    if equity_rows and os.getenv("VETO_GLOBAL_COUNCIL_LICENSED_EQUITY_APPROVED") != "true":
        raise HTTPException(403, "EQUITY_MODEL_USE_NOT_APPROVED")
    if equity_rows and (len({(r["sourceUrl"], r["period"], r["detail"]) for r in equity_rows}) != 1 or
                        any(r["source"] != "Twelve Data" or r["sourceUrl"] != "https://twelvedata.com/docs" for r in equity_rows)):
        raise HTTPException(400, "INVALID_EQUITY_PROVENANCE")
    from datetime import timezone
    import re
    geo = request.geopolitics.model_dump()
    headlines = geo["headlines"]
    if headlines and os.getenv("VETO_GLOBAL_COUNCIL_HEADLINE_MODEL_USE_APPROVED") != "true":
        raise HTTPException(403, "HEADLINE_MODEL_USE_NOT_APPROVED")
    if bool(headlines) != (geo["status"] == "OBSERVED"):
        raise HTTPException(400, "INVALID_GEOPOLITICAL_EVIDENCE")
    urls, titles, hosts_seen = set(), set(), {}
    now = datetime.now(timezone.utc)
    for i, h in enumerate(headlines, 1):
        try:
            url = urlsplit(h["url"])
            host = (url.hostname or "").removeprefix("www.")
            at = datetime.fromisoformat(h["observedAt"].replace("Z", "+00:00"))
            age = (now - at).total_seconds()
            title = " ".join(h["title"].lower().split())
            if (h["id"] != f"GEO_{i}" or url.scheme != "https" or url.username or url.password or url.port
                or url.query or url.fragment or not re.fullmatch(r"[a-z0-9][a-z0-9.-]*\.[a-z]{2,}", host)
                or host.endswith((".local", ".internal", ".localhost", ".test", ".invalid")) or host != h["source"]
                or not 0 <= age <= 172800 or h["url"] in urls or title in titles or hosts_seen.get(host, 0) >= 2):
                raise ValueError()
            urls.add(h["url"])
            titles.add(title)
            hosts_seen[host] = hosts_seen.get(host, 0) + 1
        except (ValueError, TypeError):
            raise HTTPException(400, "INVALID_GEOPOLITICAL_EVIDENCE") from None
    roles = council_roles(rows, geo)
    budget = len(roles) + 1 if roles else 0
    archive = os.getenv("VETO_GLOBAL_COUNCIL_MEMORY_ENABLED") == "true"
    from . import council_memory
    if archive:
        if not request.request_key or not request.scope_hash:
            raise HTTPException(400, "ARCHIVE_REQUEST_KEY_REQUIRED")
        try:
            with db.session(actor) as conn:
                state, previous = council_memory.reserve(conn, actor, request.request_key, request.scope_hash, budget, db.quota)
                if state == "REPLAY":
                    previous = council_memory.read(conn, actor, previous["run_id"])
                    if previous is None:
                        raise ValueError("ARCHIVE_REPORT_MISSING")
                    return {**previous, "archive_status": "SAVED"}
                if state == "PENDING":
                    raise HTTPException(409, "COUNCIL_ALREADY_PENDING")
        except OverflowError:
            raise HTTPException(429, "AI_QUOTA") from None
        except ValueError:
            raise HTTPException(409, "ARCHIVE_REQUEST_CONFLICT") from None
    elif roles:
        with db.session(actor) as conn:
            for _ in range(budget):
                if not db.quota(conn, actor, "copilot", 30):
                    raise HTTPException(429, "AI_QUOTA")
    with httpx.Client(timeout=httpx.Timeout(12), follow_redirects=False, trust_env=False) as client:
        report = run_council(client, key, os.getenv("VETO_SYNAPSE_OPENAI_MODEL") or copilot.MODEL, request.locale, rows, geo)
    if archive:
        with db.session(actor) as conn:
            council_memory.finish(conn, actor, request.request_key, report)
    return {**report, "archive_status": "SAVED" if archive else "NOT_CONFIGURED"}


class CouncilHistoryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    run_id: UUID | None = None
    compare_run_id: UUID | None = None


@app.post("/v1/council-history")
def council_history(request: CouncilHistoryRequest, actor: Actor):
    from . import council_memory
    if os.getenv("VETO_GLOBAL_COUNCIL_MEMORY_ENABLED") != "true":
        raise HTTPException(503, "ARCHIVE_NOT_CONFIGURED")
    try:
        with db.session(actor) as conn:
            if request.compare_run_id:
                if not request.run_id:
                    raise HTTPException(400, "TWO_RUNS_REQUIRED")
                comparison = council_memory.compare(conn, actor, request.compare_run_id, request.run_id)
                if comparison is None:
                    raise HTTPException(404, "REPORT_NOT_FOUND")
                return comparison
            if request.run_id:
                report = council_memory.read(conn, actor, request.run_id)
                if report is None:
                    raise HTTPException(404, "REPORT_NOT_FOUND")
                return {**report, "archive_status": "SAVED"}
            return {"runs": council_memory.history(conn, actor)}
    except ValueError:
        raise HTTPException(409, "ARCHIVE_INTEGRITY_ERROR") from None

# AI-045: opt-in durable dialogue, still behind the existing operator gateway.
class DialogueId(BaseModel):
    model_config=ConfigDict(extra="forbid")
    conversation_id: UUID


class DialogueAsk(DialogueId):
    request_id: UUID
    symbol: Literal["BTCUSDT","ETHUSDT","SOLUSDT"]
    locale: Literal["ru","en"]
    question: Annotated[str,Field(min_length=3,max_length=1600)]
    include_previous: Annotated[bool,Field(strict=True)]=False
    consent_to_store: Literal[True]


class DialogueList(BaseModel):
    model_config=ConfigDict(extra="forbid")


def dialogue_enabled():
    if os.getenv("VETO_AI_DIALOGUE_STORAGE_ENABLED")!="true" or not contextual_agent.enabled():
        raise HTTPException(503,"DIALOGUE_NOT_CONFIGURED")


@app.post("/v1/dialogue/list")
def dialogue_list(request:DialogueList,actor:Actor):
    from . import dialogue
    dialogue_enabled()
    return dialogue.list_conversations(actor)


@app.post("/v1/dialogue/read")
def dialogue_read(request:DialogueId,actor:Actor):
    from . import dialogue
    dialogue_enabled()
    return dialogue.read_conversation(actor,request.conversation_id)


@app.post("/v1/dialogue/delete")
def dialogue_delete(request:DialogueId,actor:Actor):
    from . import dialogue
    # Deletion remains available if storage is disabled, provided DB exists.
    return dialogue.delete_conversation(actor,request.conversation_id)


@app.post("/v1/dialogue/ask")
def dialogue_ask(request:DialogueAsk,actor:Actor):
    return _run_dialogue_ask(request,actor)


def _run_dialogue_ask(request:DialogueAsk,actor:UUID,*,strict_latest=False):
    from . import dialogue
    dialogue_enabled()
    if contextual_agent.SENSITIVE.search(request.question) or contextual_agent.PRIVATE_PLANNER_TEXT.search(request.question):
        raise HTTPException(400,"SENSITIVE_INPUT")
    scope={"symbol":request.symbol,"locale":request.locale,"interval":"1h","mode":"research"}
    reason=contextual_agent.native_admission(request.question,scope,allow_deferred_context=request.include_previous)
    if reason is not None:
        raise HTTPException(400,reason)
    try:
        combined,existing,reservation=dialogue.reserve(actor,request,strict_latest=True) if strict_latest else dialogue.reserve(actor,request)
    except dialogue.Conflict:
        raise HTTPException(409,"DIALOGUE_CONFLICT") from None
    except ValueError:
        raise HTTPException(400,"DIALOGUE_INPUT") from None
    if existing is not None:
        return dialogue.validate_reply(existing)
    try:
        if contextual_agent.SENSITIVE.search(combined) or contextual_agent.PRIVATE_PLANNER_TEXT.search(combined):
            raise HTTPException(400,"SENSITIVE_INPUT")
        result=contextual_ask(ContextualQuestion(symbol=request.symbol,locale=request.locale,
            question=combined,external_planner=False),actor)
        if not dialogue.finish(actor,request,reservation,result):
            raise HTTPException(409,"DIALOGUE_REMOVED")
        return result
    except Exception:
        try:
            dialogue.finish(actor,request,reservation,None)
        except Exception:
            pass
        raise


@app.post("/v1/documents/intake")
async def document_intake(request: Request, actor: Actor):
    from .document_gateway import receive_document
    return await receive_document(request, actor, session=db.session, quota=db.quota, env=os.environ)

# Separate owner-only general dialogue pilot. No storage, tools or financial context.
class GroqDialogueRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: Annotated[str, Field(min_length=1,max_length=1000)]
    locale: Literal["ru","en"]
    consent_to_external: Annotated[bool, Field(strict=True)]

@app.post("/v1/groq-dialogue")
def groq_dialogue(request: GroqDialogueRequest, actor: Actor):
    from . import groq_dialogue as pilot
    allowed={v.strip().lower() for v in os.getenv("VETO_GROQ_PILOT_ACTOR_IDS","").split(",") if v.strip()}
    if str(actor).lower() not in allowed:
        raise HTTPException(403,"OPERATOR_REQUIRED")
    def reserve():
        with db.session(actor) as conn:
            # Existing durable shared daily quota, conservatively capped at ten.
            return db.quota(conn,actor,"copilot",10)
    with httpx.Client(timeout=httpx.Timeout(10),follow_redirects=False,trust_env=False) as client:
        return pilot.answer(request.question,request.locale,request.consent_to_external,
                            env=os.environ,client=client,reserve=reserve)

# UHI-002: opt-in private turn boundary; not a public dialogue or credit grant.
class UnifiedTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: Annotated[str, Field(min_length=1, max_length=1600)]
    intent: Literal["auto", "general", "financial"] = "auto"
    symbol: Annotated[str, Field(min_length=1, max_length=80)] | None = None
    locale: Literal["ru", "en"] = "en"
    conversation_id: UUID | None = None
    request_id: UUID | None = None
    consent_to_store: Annotated[bool, Field(strict=True)] = False


@app.post("/v1/unified-turn")
def unified_turn(request: UnifiedTurnRequest, actor: Actor):
    from . import dialogue, hypothesis_book, unified_dialogue
    if os.getenv("VETO_UNIFIED_TURN_ENABLED") != "true":
        raise HTTPException(503, "UNIFIED_TURN_NOT_CONFIGURED")
    if (contextual_agent.SENSITIVE.search(request.question)
            or contextual_agent.PRIVATE_PLANNER_TEXT.search(request.question)):
        raise HTTPException(400, "SENSITIVE_INPUT")
    try:
        intent = unified_dialogue.Intent(request.intent)
        if request.consent_to_store or request.request_id is not None:
            if not request.consent_to_store or request.request_id is None or request.conversation_id is None:
                raise HTTPException(400, "STORAGE_CONSENT_AND_IDS_REQUIRED")
            from . import unified_runtime
            dialogue_enabled()
            return unified_runtime.persistent_turn(
                request.question, intent, request.symbol, pilot_symbols=hypothesis_book.SYMBOLS,
                run_native=lambda symbol, question, previous: _run_dialogue_ask(DialogueAsk(
                    conversation_id=request.conversation_id, request_id=request.request_id,
                    symbol=symbol, locale=request.locale, question=question,
                    include_previous=previous, consent_to_store=True), actor, strict_latest=True),
                validate_native=dialogue.validate_reply)
        prior = None
        if (request.conversation_id is not None and intent is not unified_dialogue.Intent.GENERAL
                and unified_dialogue.is_followup(request.question)):
            dialogue_enabled()
            history = dialogue.read_conversation(actor, request.conversation_id)
            prior = unified_dialogue.prior_from_history(history["turns"], locale=request.locale,
                pilot_symbols=hypothesis_book.SYMBOLS, validate_native=dialogue.validate_reply)
            if prior is not None and (contextual_agent.SENSITIVE.search(prior.question)
                    or contextual_agent.PRIVATE_PLANNER_TEXT.search(prior.question)):
                raise HTTPException(400, "SENSITIVE_INPUT")
        return unified_dialogue.dispatch_turn(
            request.question, intent, request.symbol,
            pilot_symbols=hypothesis_book.SYMBOLS,
            native=lambda symbol, question: contextual_ask(ContextualQuestion(
                symbol=symbol, locale=request.locale, question=question,
                external_planner=False), actor),
            validate_native=dialogue.validate_reply, prior=prior, combine=dialogue.combine)
    except ValueError:
        raise HTTPException(400, "UNIFIED_TURN_INVALID") from None
