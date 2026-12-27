"""Opt-in internal ASGI API. Mount behind a server-side BFF, never ship its key to a client."""

import asyncio
import os
from decimal import Decimal
from hmac import compare_digest

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .atlas import Snapshot, project
from .exchange import VENUES, ExchangeAdapter, Strict, license_mode
from .feeds import clock, poll
from .helix import Experiment, evaluate
from .risk import Observation, Plan, assess, guardian


def authenticate(authorization: str | None = Header(default=None)):
    token = os.getenv("VETO_QUANT_INTERNAL_TOKEN", "")
    if len(token) < 32 or not compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
        raise HTTPException(403, "internal access only")


app = FastAPI(
    title="VETO research",
    version="3.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    dependencies=[Depends(authenticate)],
)


@app.exception_handler(RequestValidationError)
@app.exception_handler(ValueError)
@app.exception_handler(ArithmeticError)
async def invalid(request, exc):
    return JSONResponse(
        {
            "status": "UNAVAILABLE",
            "reason": "INVALID_OR_INSUFFICIENT_EVIDENCE",
            "execution_authorized": False,
        },
        status_code=422,
    )


class Scenario(Strict):
    plan: Plan
    observation: Observation | None = None


def envelope(data):
    return {
        "schema": "veto.quant.v3",
        "environment": "SIMULATION",
        "execution_authorized": False,
        "data": data,
    }


@app.post("/v3/atlas")
def atlas(snapshot: Snapshot):
    return envelope(project(snapshot))


@app.post("/v3/helix")
def helix(experiment: Experiment):
    return envelope(evaluate(experiment))


@app.post("/v3/risk")
def risk(scenario: Scenario):
    data = assess(scenario.plan)
    if scenario.observation:
        data["guardian"] = guardian(scenario.plan, scenario.observation, data["math"]["break_even"])
        if isinstance(data["guardian"].get("level"), Decimal):
            data["guardian"]["level"] = str(data["guardian"]["level"])
    data["math"] = {k: str(v) if v is not None else None for k, v in data["math"].items()}
    return envelope(data)


@app.get("/v3/markets/{asset}")
async def market(asset: str):
    """One internal snapshot, bounded to five venues. No account lookup."""
    if license_mode() != "INTERNAL":
        raise HTTPException(403, "internal market reads disabled")
    ExchangeAdapter("binance", asset)
    adapters = [ExchangeAdapter(v, asset) for v in VENUES if v != "deribit" or asset in ("BTC", "ETH")]
    async with httpx.AsyncClient(timeout=6) as client:
        results = await asyncio.gather(*(poll(a, client) for a in adapters))
    rows = [e for events, _ in results for e in events]
    snapshot = project(Snapshot(assets=[asset], as_of_ms=clock(), events=rows))
    snapshot["provider_errors"] = {a.venue: err for a, (_, err) in zip(adapters, results, strict=True) if err}
    return envelope(snapshot) | {"environment": "OBSERVATION"}
