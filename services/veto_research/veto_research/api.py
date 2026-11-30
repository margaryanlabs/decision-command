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

from . import copilot, db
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
