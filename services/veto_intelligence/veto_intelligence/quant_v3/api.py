"""Opt-in internal ASGI API. Mount behind a server-side BFF, never ship its key to a client."""

import asyncio
import os
from hmac import compare_digest

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ..hierarchical_kill_switch import KillSwitchState
from .api_guard import InternalGuard
from .recorded_macro import recorded
from .atlas import Snapshot, project
from .chart import ChartRequest, ChartResponse, build_packet
from .exchange import VENUES, ExchangeAdapter, Timeframe, Venue, license_mode
from .feeds import clock, poll
from .helix import Experiment, evaluate
from .history import connect_history
from .macro import DataProviderRegistry
from .replay import replay, replay_sleeves
from .risk import Scenario, scenario_result
from .sleeves.panel import Mode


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

app.add_middleware(InternalGuard)
app.state.macro_registry = DataProviderRegistry()


@app.get("/v3/health")
async def health():
    ready = (os.getenv("EXECUTION_AUTHORIZED") == "false" and license_mode() == "INTERNAL"
             and os.getenv("VETO_CLICKHOUSE_USERNAME") == "veto_quant_reader"
             and os.getenv("VETO_QUANT_RECORDED_MACRO") == "1")
    if ready:
        try:
            async with asyncio.timeout(4), connect_history() as store:
                sink = store.sink
                for table in ("normalized_observations", "quant_macro", "quant_sleeve_hours"):
                    result = await sink.client.post(sink.endpoint, params={
                        "database": sink.database, "query": f"SELECT * FROM {table} LIMIT 0",
                    })
                    result.raise_for_status()
        except (TimeoutError, httpx.HTTPError, ValueError, RuntimeError, OSError):
            ready = False
    return JSONResponse(envelope({"ready": ready, "checked_ms": clock()}) | {"environment": "HEALTH"},
                        status_code=200 if ready else 503)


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


def envelope(data):
    return {
        "schema": "veto.quant.v3",
        "environment": "SIMULATION",
        "execution_authorized": False,
        "data": data,
    }


@app.post("/v3/atlas")
def atlas(snapshot: Snapshot):
    # A future cutoff must not unlock a receipt inside the DELAYED embargo.
    if snapshot.as_of_ms > clock():
        raise ValueError("invalid ATLAS cutoff")
    payload = project(snapshot)
    payload["data_provider_registry"] = app.state.macro_registry.snapshot(snapshot.as_of_ms)
    return envelope(payload)


@app.get("/v3/atlas/providers")
async def atlas_providers(as_of_ms: int | None = None):
    """Poll internal sources now or replay stored receipts. Never backdate a new poll."""
    mode = license_mode()
    if mode == "OFF" or (mode != "INTERNAL" and as_of_ms is None):
        raise HTTPException(403, "macro reads disabled")
    if os.getenv("VETO_QUANT_RECORDED_MACRO") == "1":
        cutoff = clock() if as_of_ms is None else as_of_ms
        if mode != "INTERNAL":
            raise HTTPException(403, "internal receipts only")
        if not 0 < cutoff <= clock():
            raise ValueError("invalid receipt cutoff")
        try:
            rows = await recorded(cutoff)
        except (httpx.HTTPError, RuntimeError, ValueError, ArithmeticError, LookupError, TypeError) as exc:
            raise HTTPException(503, "macro history unavailable") from exc
        return envelope({"as_of_ms": cutoff, "mode": mode, "source": "quant_macro",
                         "data_provider_registry": rows}) | {
            "environment": "OBSERVATION" if as_of_ms is None else "REPLAY"
        }
    registry = app.state.macro_registry
    if as_of_ms is None:
        async with httpx.AsyncHTTPTransport(retries=0) as transport:
            await registry.refresh(transport)
        cutoff = clock()
    else:
        if not 0 < as_of_ms <= clock():
            raise ValueError("invalid macro cutoff")
        cutoff = as_of_ms
    payload = {"as_of_ms": cutoff, "mode": mode, "data_provider_registry": registry.snapshot(cutoff)}
    return envelope(payload) | {"environment": "OBSERVATION" if as_of_ms is None else "REPLAY"}


@app.post("/v3/helix")
def helix(experiment: Experiment):
    return envelope(evaluate(experiment))


@app.post("/v3/risk")
def risk(scenario: Scenario):
    return envelope(scenario_result(scenario))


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


@app.post("/v3/chart/overlay", response_model=ChartResponse)
def chart_overlay(request: ChartRequest):
    if request.as_of_ms > clock():
        raise ValueError("future cutoff")
    return envelope(build_packet(request))


@app.get("/v3/chart/{venue}/{asset}", response_model=ChartResponse)
async def chart_market(venue: Venue, asset: str, timeframe: Timeframe):
    if license_mode() != "INTERNAL":
        raise HTTPException(403, "internal market reads disabled")
    adapter = ExchangeAdapter(venue, asset, timeframe)
    async with httpx.AsyncClient(timeout=6) as client:
        bars, errors = await poll(adapter, client, candles_only=True)
    request = ChartRequest(
        asset=asset,
        venue=venue,
        timeframe=timeframe,
        as_of_ms=clock(),
        candles=[bar.model_dump() for bar in bars],
    )
    packet = build_packet(request, provider_error=errors[0] if errors else None)
    return envelope(packet) | {"environment": "OBSERVATION"}


@app.get("/v3/history/{venue}/{asset}")
async def recorded_market(
    venue: Venue,
    asset: str,
    timeframe: Timeframe,
    as_of_ms: int | None = None,
    bars: int = Query(default=300, ge=1, le=10000),
):
    """One recorded snapshot. Never substitute current upstream data for absent history."""
    if license_mode() != "INTERNAL":
        raise HTTPException(403, "internal history disabled")
    adapter = ExchangeAdapter(venue, asset, timeframe)
    now = clock()
    cutoff = now if as_of_ms is None else as_of_ms
    if not 0 < cutoff <= now:
        raise ValueError("invalid replay clock")
    try:
        async with connect_history() as store:
            data = await replay(store, adapter, cutoff, bars)
    except (httpx.HTTPError, RuntimeError, ValueError, ArithmeticError, LookupError, TypeError) as exc:
        raise HTTPException(503, "market history unavailable") from exc
    return envelope(data) | {"environment": "REPLAY"}


@app.get("/v3/replay/sleeves/{dataset}")
async def recorded_sleeves(dataset: str, as_of_ms: int, mode: Mode = "RECEIPT"):
    """Internal bounded replay only. Archive ingestion and parameter sweeps stay offline."""
    if license_mode() != "INTERNAL":
        raise HTTPException(403, "internal history disabled")
    if not 0 < as_of_ms <= clock() or len(dataset) != 64 or any(c not in "0123456789abcdef" for c in dataset):
        raise ValueError("invalid dataset or replay clock")
    switches = getattr(app.state, "sleeve_replay_switches", None)
    if not isinstance(switches, KillSwitchState):
        return JSONResponse(
            {
                **envelope(None),
                "environment": "REPLAY",
                "status": "UNAVAILABLE",
                "reason": "MISSING_RISK_STATE",
            },
            status_code=503,
        )
    try:
        async with connect_history() as store:
            data = await replay_sleeves(store, dataset, as_of_ms, switches=switches, mode=mode)
    except (httpx.HTTPError, RuntimeError, ValueError, ArithmeticError, LookupError, TypeError):
        return JSONResponse(
            {
                **envelope(None),
                "environment": "REPLAY",
                "status": "UNAVAILABLE",
                "reason": "INCOMPLETE_HISTORY",
            },
            status_code=503,
        )
    return envelope(data) | {"environment": "REPLAY"}
