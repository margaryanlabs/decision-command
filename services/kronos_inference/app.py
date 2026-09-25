from __future__ import annotations

import asyncio
import copy
import hashlib
import hmac
import logging
import math
import os
import sys
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
import torch
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

KRONOS_SOURCE_DIR = os.getenv("KRONOS_SOURCE_DIR", "/opt/kronos")
if KRONOS_SOURCE_DIR not in sys.path:
    sys.path.insert(0, KRONOS_SOURCE_DIR)

from model import Kronos, KronosPredictor, KronosTokenizer  # noqa: E402

MODEL_ID = (os.getenv("KRONOS_MODEL_ID") or "NeoQuasar/Kronos-small").strip()
TOKENIZER_ID = (os.getenv("KRONOS_TOKENIZER_ID") or "NeoQuasar/Kronos-Tokenizer-base").strip()
REPO_COMMIT = (os.getenv("KRONOS_REPO_COMMIT") or "67b630e67f6a18c9e9be918d9b4337c960db1e9a").strip()
API_TOKEN = os.getenv("KRONOS_API_TOKEN") or ""
MAX_CONTEXT = int(os.getenv("KRONOS_MAX_CONTEXT", "512"))
DEVICE_REQUEST = (os.getenv("KRONOS_DEVICE") or "auto").strip().lower()
FORECAST_CACHE_MAX_ENTRIES = max(1, int(os.getenv("KRONOS_FORECAST_CACHE_MAX_ENTRIES", "256")))

MIN_CONTEXT = 64
MAX_PRED_LEN = 96
MAX_SAMPLE_COUNT = 12

app = FastAPI(title="VETO Kronos Inference", version="1.0.2")
logger = logging.getLogger("veto.kronos")
_inference_lock = asyncio.Lock()


class Candle(BaseModel):
    timestamp_ms: int = Field(gt=0)
    open: float
    high: float
    low: float
    close: float
    volume: float = Field(ge=0)
    amount: float | None = Field(default=None, ge=0)


class ForecastRequest(BaseModel):
    instrument_id: str = Field(min_length=1, max_length=96)
    interval_seconds: int = Field(default=300, ge=60, le=86400)
    pred_len: int = Field(default=12, ge=1, le=MAX_PRED_LEN)
    sample_count: int = Field(default=4, ge=1, le=MAX_SAMPLE_COUNT)
    candles: list[Candle] = Field(min_length=MIN_CONTEXT, max_length=4096)
    # An event producer may supply a material-state hash to deliberately bypass
    # the closed-candle cache. It must change only for evidence-worthy events.
    event_refresh_key: str | None = Field(default=None, max_length=128)


@dataclass(slots=True)
class RuntimeState:
    predictor: KronosPredictor | None = None
    device: str | None = None
    loaded_at: float | None = None
    load_error: str | None = None


state = RuntimeState()
_forecast_cache: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()
_forecast_cache_hits = 0
_forecast_cache_misses = 0
_forecast_cache_evictions = 0


def _forecast_cache_key(req: ForecastRequest) -> str:
    """Bind a result to immutable evidence plus every output-affecting setting."""
    # A closed timestamp alone is not sufficient if a venue corrects historical
    # candles. Fingerprint the exact bounded context without retaining it twice.
    evidence = "|".join(
        f"{row.timestamp_ms}:{row.open}:{row.high}:{row.low}:{row.close}:{row.volume}:{row.amount}"
        for row in req.candles[-MAX_CONTEXT:]
    )
    evidence_hash = hashlib.sha256(evidence.encode("utf-8")).hexdigest()
    configuration = "|".join(
        (
            req.instrument_id.strip().upper(),
            str(req.interval_seconds),
            str(req.pred_len),
            str(req.sample_count),
            str(req.candles[-1].timestamp_ms),
            MODEL_ID,
            TOKENIZER_ID,
            REPO_COMMIT,
            str(MAX_CONTEXT),
            req.event_refresh_key or "",
            evidence_hash,
        )
    )
    return hashlib.sha256(configuration.encode("utf-8")).hexdigest()


def _cache_get(key: str) -> dict[str, Any] | None:
    global _forecast_cache_hits
    cached = _forecast_cache.get(key)
    if cached is None:
        return None
    generated_at, result = cached
    _forecast_cache.move_to_end(key)
    _forecast_cache_hits += 1
    served = copy.deepcopy(result)
    diagnostics = served.setdefault("diagnostics", {})
    diagnostics["cache_status"] = "HIT"
    diagnostics["cache_age_ms"] = round(max(0.0, (time.time() - generated_at) * 1000.0), 2)
    return served


def _cache_put(key: str, result: dict[str, Any]) -> dict[str, Any]:
    global _forecast_cache_evictions
    stored = copy.deepcopy(result)
    stored.setdefault("diagnostics", {})["cache_status"] = "MISS"
    _forecast_cache[key] = (time.time(), stored)
    _forecast_cache.move_to_end(key)
    while len(_forecast_cache) > FORECAST_CACHE_MAX_ENTRIES:
        _forecast_cache.popitem(last=False)
        _forecast_cache_evictions += 1
    return copy.deepcopy(stored)


def _resolve_device() -> str:
    if DEVICE_REQUEST in {"cpu", "cuda", "mps"}:
        if DEVICE_REQUEST == "cuda" and not torch.cuda.is_available():
            raise RuntimeError("KRONOS_DEVICE=cuda requested but CUDA is unavailable")
        if DEVICE_REQUEST == "mps" and not torch.backends.mps.is_available():
            raise RuntimeError("KRONOS_DEVICE=mps requested but MPS is unavailable")
        return DEVICE_REQUEST
    if DEVICE_REQUEST != "auto":
        raise RuntimeError("KRONOS_DEVICE must be one of auto/cpu/cuda/mps")
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def _load_models() -> None:
    device = _resolve_device()
    tokenizer = KronosTokenizer.from_pretrained(TOKENIZER_ID)
    model = Kronos.from_pretrained(MODEL_ID)
    tokenizer.eval()
    model.eval()
    state.predictor = KronosPredictor(
        model,
        tokenizer,
        device=device,
        max_context=MAX_CONTEXT,
    )
    state.device = device
    state.loaded_at = time.time()
    state.load_error = None


@app.on_event("startup")
async def startup() -> None:
    try:
        await asyncio.to_thread(_load_models)
    except Exception as exc:  # pragma: no cover - deployment/runtime diagnostic
        state.load_error = f"{type(exc).__name__}: {exc}"
        raise


def _authorized(authorization: str | None) -> bool:
    if not API_TOKEN:
        return True
    if not authorization or not authorization.startswith("Bearer "):
        return False
    supplied = authorization.removeprefix("Bearer ").strip()
    return hmac.compare_digest(supplied, API_TOKEN)


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    return {
        "status": "ok" if state.predictor is not None else "loading",
        "model_id": MODEL_ID,
        "repo_commit": REPO_COMMIT,
    }


@app.get("/readyz")
def readyz() -> dict[str, Any]:
    if state.predictor is None:
        raise HTTPException(status_code=503, detail=state.load_error or "model not loaded")
    return {
        "status": "ready",
        "model_id": MODEL_ID,
        "tokenizer_id": TOKENIZER_ID,
        "device": state.device,
        "max_context": MAX_CONTEXT,
        "repo_commit": REPO_COMMIT,
    }


def _validate_and_frame(req: ForecastRequest) -> tuple[pd.DataFrame, pd.Series, pd.Series]:
    rows = req.candles[-MAX_CONTEXT:]
    timestamps = [row.timestamp_ms for row in rows]
    if timestamps != sorted(timestamps) or len(set(timestamps)) != len(timestamps):
        raise ValueError("candle timestamps must be strictly increasing and unique")

    expected_ms = req.interval_seconds * 1000
    gaps = [right - left for left, right in zip(timestamps, timestamps[1:])]
    if any(gap != expected_ms for gap in gaps):
        raise ValueError("candle sequence contains a gap or interval mismatch")

    records: list[dict[str, float]] = []
    for row in rows:
        values = (row.open, row.high, row.low, row.close, row.volume)
        if any(not math.isfinite(float(value)) for value in values):
            raise ValueError("candle values must be finite")
        if min(row.open, row.high, row.low, row.close) <= 0:
            raise ValueError("OHLC prices must be positive")
        if row.high < max(row.open, row.close, row.low):
            raise ValueError("candle high is inconsistent")
        if row.low > min(row.open, row.close, row.high):
            raise ValueError("candle low is inconsistent")
        amount = float(row.amount) if row.amount is not None else float(row.close * row.volume)
        if not math.isfinite(amount) or amount < 0:
            raise ValueError("candle amount must be finite and non-negative")
        records.append(
            {
                "open": float(row.open),
                "high": float(row.high),
                "low": float(row.low),
                "close": float(row.close),
                "volume": float(row.volume),
                "amount": amount,
            }
        )

    # Upstream Kronos timestamp features use the pandas `.dt` accessor, which is
    # available on Series but not DatetimeIndex. Keep the DataFrame index for our
    # diagnostics while passing Series to KronosPredictor.
    x_index = pd.DatetimeIndex(pd.to_datetime(timestamps, unit="ms", utc=True))
    step = pd.to_timedelta(req.interval_seconds, unit="s")
    y_index = pd.date_range(
        start=x_index[-1] + step,
        periods=req.pred_len,
        freq=step,
    )
    x_timestamp = pd.Series(x_index, name="timestamps")
    y_timestamp = pd.Series(y_index, name="timestamps")
    frame = pd.DataFrame(records, index=x_index)
    return frame, x_timestamp, y_timestamp


def _horizon_label(interval_seconds: int, pred_len: int) -> str:
    seconds = interval_seconds * pred_len
    if seconds % 3600 == 0:
        return f"{seconds // 3600}h"
    if seconds % 60 == 0:
        return f"{seconds // 60}m"
    return f"{seconds}s"


def _forecast_sync(req: ForecastRequest) -> dict[str, Any]:
    predictor = state.predictor
    if predictor is None:
        raise RuntimeError("Kronos predictor is not loaded")

    started = time.perf_counter()
    frame, x_timestamp, y_timestamp = _validate_and_frame(req)
    repeated_frames = [frame] * req.sample_count
    repeated_x = [x_timestamp] * req.sample_count
    repeated_y = [y_timestamp] * req.sample_count

    predictions = predictor.predict_batch(
        repeated_frames,
        repeated_x,
        repeated_y,
        pred_len=req.pred_len,
        T=1.0,
        top_k=0,
        top_p=0.9,
        sample_count=1,
        verbose=False,
    )

    last_close = float(frame["close"].iloc[-1])
    close_paths: list[np.ndarray] = []
    final_log_returns: list[float] = []
    for prediction in predictions:
        path = np.asarray(prediction["close"], dtype=np.float64)
        if path.shape != (req.pred_len,) or not np.isfinite(path).all() or np.any(path <= 0):
            continue
        close_paths.append(path)
        final_log_returns.append(float(np.log(path[-1] / last_close)))

    if not close_paths:
        raise RuntimeError("Kronos produced no valid positive finite forecast paths")

    realized_closes = np.asarray(frame["close"], dtype=np.float64)
    recent = realized_closes[-min(len(realized_closes), 96):]
    if len(recent) >= 3:
        recent_step_sigma = float(np.std(np.diff(np.log(recent)), ddof=1))
    else:
        recent_step_sigma = 0.0
    horizon_sigma = max(1e-4, recent_step_sigma * math.sqrt(req.pred_len))

    return_array = np.asarray(final_log_returns, dtype=np.float64)
    mean_return = float(np.mean(return_array))
    return_std = float(np.std(return_array, ddof=1)) if len(return_array) > 1 else 0.0
    direction_sign = 1.0 if mean_return >= 0 else -1.0
    agreement = float(np.mean(np.sign(return_array) == direction_sign))

    direction_score = float(np.tanh(mean_return / horizon_sigma))
    dispersion_ratio = min(1.0, return_std / horizon_sigma)
    disagreement_component = min(1.0, 2.0 * (1.0 - agreement))
    uncertainty = min(1.0, 0.65 * dispersion_ratio + 0.35 * disagreement_component)
    signal_strength = min(1.0, abs(mean_return) / max(0.75 * horizon_sigma, 1e-9))
    confidence = 100.0 * (1.0 - uncertainty) * signal_strength
    sample_adequacy = "OBSERVED"
    if len(return_array) < 2:
        # One stochastic path cannot estimate dispersion/agreement. Fail closed
        # instead of presenting zero uncertainty and an artificially high score.
        uncertainty = 1.0
        confidence = 0.0
        sample_adequacy = "INSUFFICIENT"

    mean_path = np.mean(np.stack(close_paths, axis=0), axis=0)
    normalized_trajectory = mean_path / last_close - 1.0
    elapsed_ms = (time.perf_counter() - started) * 1000.0

    return {
        "model_version": f"{MODEL_ID}@{REPO_COMMIT[:12]}",
        "direction_score": round(direction_score, 8),
        "confidence": round(max(0.0, min(100.0, confidence)), 6),
        "uncertainty": round(max(0.0, min(1.0, uncertainty)), 8),
        "horizon": _horizon_label(req.interval_seconds, req.pred_len),
        "trajectory": [round(float(value), 8) for value in normalized_trajectory],
        "diagnostics": {
            "instrument_id": req.instrument_id,
            "sample_count": len(close_paths),
            "requested_sample_count": req.sample_count,
            "sample_adequacy": sample_adequacy,
            "context_candles": len(frame),
            "pred_len": req.pred_len,
            "interval_seconds": req.interval_seconds,
            "mean_forecast_log_return": round(mean_return, 10),
            "forecast_return_std": round(return_std, 10),
            "directional_agreement": round(agreement, 8),
            "recent_horizon_sigma": round(horizon_sigma, 10),
            "mean_forecast_close_path": [round(float(value), 8) for value in mean_path],
            "last_observed_close": last_close,
            "last_observed_timestamp_ms": int(frame.index[-1].timestamp() * 1000),
            "device": state.device,
            "repo_commit": REPO_COMMIT,
            "inference_ms": round(elapsed_ms, 2),
            "generated_at_unix_ms": int(time.time() * 1000),
            "grants_decision_authority": False,
            "grants_risk_authority": False,
            "grants_execution_authority": False,
        },
    }


@app.post("/forecast")
async def forecast(
    req: ForecastRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    if not _authorized(authorization):
        raise HTTPException(status_code=401, detail="unauthorized")
    if state.predictor is None:
        raise HTTPException(status_code=503, detail=state.load_error or "model not loaded")
    try:
        async with _inference_lock:
            global _forecast_cache_misses
            cache_key = _forecast_cache_key(req)
            cached = _cache_get(cache_key)
            if cached is not None:
                return cached
            _forecast_cache_misses += 1
            result = await asyncio.to_thread(_forecast_sync, req)
            return _cache_put(cache_key, result)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Kronos inference failed for %s", req.instrument_id)
        raise HTTPException(status_code=500, detail=f"Kronos inference failed: {type(exc).__name__}") from exc
