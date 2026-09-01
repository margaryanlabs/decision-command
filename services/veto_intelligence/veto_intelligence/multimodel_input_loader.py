from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Any, Mapping

import asyncpg

from .external_inference import ExternalInferenceError, call_external_inference
from .external_provider_registry import ExternalProviderConfig, load_external_provider_registry
from .kronos_market_data import build_kronos_request_payload, fetch_closed_bybit_klines, veto_instrument_id
from .multimodel_runtime import MultimodelRuntimeInput
from .provider_payloads import kronos_response_to_evidence
from .veto_core_provider import VetoCoreSignal, normalize_veto_core_signal

MULTIMODEL_INPUT_LOADER_VERSION = "multimodel-input-loader-v1"
MAX_VETO_CORE_AGE_SECONDS = 120.0


def _mapping(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _confidence_pct(value: Any) -> float:
    try:
        confidence = float(value)
    except (TypeError, ValueError):
        return 0.0
    if 0.0 <= confidence <= 1.0:
        confidence *= 100.0
    return max(0.0, min(100.0, confidence))


def veto_core_direction_score(
    *,
    direction: str | None,
    score: Any,
    candidate_decision: str | None,
) -> float | None:
    candidate = (candidate_decision or "").strip().upper()
    if candidate == "VETO":
        return None
    raw_direction = (direction or "").strip().upper()
    if raw_direction not in {"LONG", "SHORT"}:
        return None
    try:
        strength = max(0.0, min(1.0, float(score) / 100.0))
    except (TypeError, ValueError):
        return None
    sign = 1.0 if raw_direction == "LONG" else -1.0
    return sign * strength


def _horizon_label(interval_minutes: int, pred_len: int) -> str:
    total_minutes = interval_minutes * pred_len
    if total_minutes % 60 == 0:
        return f"{total_minutes // 60}h"
    return f"{total_minutes}m"


async def load_veto_core_evidence(
    pool: asyncpg.Pool,
    symbol: str,
    *,
    horizon: str,
    now: datetime | None = None,
):
    observed_now = now or datetime.now(timezone.utc)
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """select symbol,direction,event_ts,action,score,confidence,evidence,model_version,expires_at
                 from public.veto_trade_admission_latest
                where upper(symbol)=upper($1)
                order by event_ts desc limit 1""",
            symbol,
        )
        regime = None
        instrument_id = veto_instrument_id(symbol)
        if await conn.fetchval("select to_regclass('veto.regime_snapshots')"):
            regime = await conn.fetchrow(
                """select primary_regime,confidence,observed_at,regime_model_version
                     from veto.regime_snapshots
                    where instrument_id=$1
                    limit 1""",
                instrument_id,
            )
    if row is None or row["event_ts"] is None:
        return None
    event_ts = row["event_ts"]
    if event_ts.tzinfo is None:
        event_ts = event_ts.replace(tzinfo=timezone.utc)
    age = max(0.0, (observed_now - event_ts.astimezone(timezone.utc)).total_seconds())
    if age > MAX_VETO_CORE_AGE_SECONDS:
        return None

    evidence = _mapping(row["evidence"])
    candidate = str(evidence.get("candidate_decision") or row["action"] or "")
    direction_score = veto_core_direction_score(
        direction=str(row["direction"]) if row["direction"] is not None else None,
        score=row["score"],
        candidate_decision=candidate,
    )
    regime_name = str(regime["primary_regime"]) if regime is not None else None
    return normalize_veto_core_signal(
        VetoCoreSignal(
            model_version=str(row["model_version"] or "admission-v0.2"),
            direction_score=direction_score,
            confidence=_confidence_pct(row["confidence"]),
            horizon=horizon,
            evidence_reference=f"trade-admission:{symbol.upper()}:{event_ts.isoformat()}",
            regime=regime_name,
            admission_state=candidate,
        )
    )


class KronosMultimodelInputLoader:
    """Load aligned VETO Core + Kronos evidence once per newly closed Bybit candle."""

    def __init__(
        self,
        pool: asyncpg.Pool,
        symbols: tuple[str, ...],
        *,
        interval_minutes: int = 5,
        lookback: int = 400,
        pred_len: int = 12,
        sample_count: int = 4,
    ) -> None:
        if not symbols:
            raise ValueError("symbols are required")
        if interval_minutes <= 0 or lookback < 64 or pred_len <= 0 or sample_count <= 0:
            raise ValueError("invalid Kronos loader configuration")
        self.pool = pool
        self.symbols = tuple(symbol.strip().upper() for symbol in symbols if symbol.strip())
        self.interval_minutes = interval_minutes
        self.lookback = lookback
        self.pred_len = pred_len
        self.sample_count = sample_count
        self._last_processed_candle: dict[str, int] = {}
        registry = load_external_provider_registry()
        self.kronos = next(row for row in registry if row.provider == "KRONOS")
        self.horizon = _horizon_label(interval_minutes, pred_len)

    def _validate_provider(self) -> ExternalProviderConfig:
        row = self.kronos
        if not row.enabled:
            raise RuntimeError("VETO_KRONOS_ENABLED is false")
        if not (row.endpoint or "").strip():
            raise RuntimeError("VETO_KRONOS_ENDPOINT is required")
        return row

    async def _load_symbol(self, symbol: str) -> MultimodelRuntimeInput | None:
        provider = self._validate_provider()
        try:
            candles = await fetch_closed_bybit_klines(
                symbol,
                interval_minutes=self.interval_minutes,
                limit=self.lookback,
            )
        except Exception as exc:
            print(f"multimodel-kline {symbol} error: {type(exc).__name__}: {exc}")
            return None
        latest_ts = candles[-1].timestamp_ms
        if self._last_processed_candle.get(symbol) == latest_ts:
            return None

        payload = build_kronos_request_payload(
            symbol,
            candles,
            interval_minutes=self.interval_minutes,
            pred_len=self.pred_len,
            sample_count=self.sample_count,
        )
        evidence_reference = (
            f"bybit-linear-kline:{symbol}:{latest_ts}:{self.interval_minutes}m:{len(candles)}"
        )
        try:
            response = await call_external_inference(
                provider="KRONOS",
                endpoint=str(provider.endpoint),
                payload=payload,
                timeout_seconds=provider.timeout_seconds,
                bearer_token=provider.api_token,
            )
            kronos_evidence = kronos_response_to_evidence(
                response.payload,
                evidence_reference=evidence_reference,
            )
        except (ExternalInferenceError, KeyError, TypeError, ValueError) as exc:
            print(f"multimodel-kronos {symbol} error: {type(exc).__name__}: {exc}")
            return None

        now = datetime.now(timezone.utc)
        veto_evidence = await load_veto_core_evidence(
            self.pool,
            symbol,
            horizon=self.horizon,
            now=now,
        )
        evidence_rows = (kronos_evidence,) if veto_evidence is None else (veto_evidence, kronos_evidence)
        self._last_processed_candle[symbol] = latest_ts
        return MultimodelRuntimeInput(
            instrument_id=veto_instrument_id(symbol),
            observed_at=now,
            evidence=evidence_rows,
        )

    async def __call__(self) -> tuple[MultimodelRuntimeInput, ...]:
        rows = await asyncio.gather(*(self._load_symbol(symbol) for symbol in self.symbols))
        return tuple(row for row in rows if row is not None)
