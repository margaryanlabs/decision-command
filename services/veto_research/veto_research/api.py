"""Private operator API. The Charts server asserts the verified user identity."""
from dataclasses import asdict
from datetime import datetime
from hmac import compare_digest
import os
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException
import httpx
from pydantic import BaseModel, ConfigDict, Field

from . import copilot, db, market_brief, scenario_sentinel, contextual_agent, observatory, chart_integration
from .model_development import model_lab_snapshot
from .study import Protocol
from .worker import VERSION_BY_JOB

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def operator(authorization: Annotated[str | None, Header()] = None,
             x_veto_actor: Annotated[str | None, Header()] = None) -> UUID:
    token = os.getenv("VETO_RESEARCH_GATEWAY_TOKEN", "")
    if len(token) < 48 or not authorization or not compare_digest(authorization.encode(), f"Bearer {token}".encode()):
        raise HTTPException(404, "NOT_FOUND")
    try:
        return UUID(x_veto_actor or "")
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
        from .microstructure_context import configured
        result["microstructure_context"]=configured(symbol,market_brief.now_ms())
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
    if not contextual_agent.enabled():
        raise HTTPException(503,"CONTEXTUAL_AGENT_NOT_CONFIGURED")
    if contextual_agent.SENSITIVE.search(request.question):
        raise HTTPException(400,"SENSITIVE_INPUT")
    with db.session(actor) as conn:
        if not db.quota(conn,actor,"copilot",30):
            raise HTTPException(429,"AI_QUOTA")
    cutoff=market_brief.now_ms()
    scope={"symbol":request.symbol,"locale":request.locale,"interval":"1h","mode":"research"}
    cached=contextual_agent.RequestObservation(
        lambda: contextual_agent.load_common_observation(db.session,actor,request.symbol,cutoff))
    def read_tool(name):
        if name=="microstructure":
            from .microstructure_context import configured
            context=configured(request.symbol,market_brief.now_ms())
            return {"state":"OBSERVED","context":context} if context["facts"] else {"state":"NO_MICROSTRUCTURE"}
        if name=="sentinel":
            with db.session(actor) as conn:
                return contextual_agent.private_watches(conn,actor,request.symbol,cutoff)
        observation,objects=cached.get()
        return contextual_agent.project(name,observation,cutoff,objects)
    key=copilot.active_provider() if request.external_planner and os.getenv("VETO_CONTEXTUAL_EXTERNAL_PLANNER_APPROVED")=="true" else None
    if not key:
        return observatory.capture_agent(actor,contextual_agent.answer(request.question,scope,read_tool))
    with httpx.Client(timeout=12,follow_redirects=False,trust_env=False) as client:
        return observatory.capture_agent(actor,contextual_agent.answer(request.question,scope,read_tool,
            planner=lambda question,public_scope: contextual_agent.external_plan(client,key,question,public_scope)))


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
