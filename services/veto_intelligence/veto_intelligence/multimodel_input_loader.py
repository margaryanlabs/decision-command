from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any

import asyncpg

from .external_inference import ExternalInferenceError, call_external_inference
from .external_provider_registry import ExternalProviderConfig, load_external_provider_registry
from .financial_narrative_feed import (
    build_fingpt_request_payload,
    fetch_gdelt_narrative_documents,
    fingpt_batch_response_to_evidence,
)
from .kronos_market_data import build_kronos_request_payload, fetch_closed_bybit_klines, veto_instrument_id
from .multimodel_evidence import ModelEvidence
from .multimodel_runtime import MultimodelRuntimeInput
from .provider_payloads import kronos_response_to_evidence
from .veto_core_provider import VetoCoreSignal, normalize_veto_core_signal

MULTIMODEL_INPUT_LOADER_VERSION = "multimodel-input-loader-v5-isolated-sensors"
MAX_VETO_CORE_AGE_SECONDS = 120.0
FAST_SENSOR_REFRESH_SECONDS = 60
RECENT_KRONOS_AGE_SECONDS = 15 * 60
RECENT_FINGPT_AGE_SECONDS = 2 * 60 * 60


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


async def load_recent_provider_evidence(
    pool: asyncpg.Pool,
    instrument_id: str,
    provider: str,
    *,
    now: datetime,
    max_age_seconds: int,
) -> ModelEvidence | None:
    cutoff = now - timedelta(seconds=max_age_seconds)
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """select provider,model_version,signal_name,direction_score,confidence,
                      uncertainty,horizon,evidence_reference,metadata,observed_at
                 from veto.multimodel_evidence
                where instrument_id=$1
                  and upper(provider)=upper($2)
                  and observed_at >= $3
                order by observed_at desc
                limit 1""",
            instrument_id,
            provider,
            cutoff,
        )
    if row is None:
        return None
    metadata = row["metadata"]
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata)
        except json.JSONDecodeError:
            metadata = {}
    if not isinstance(metadata, dict):
        metadata = {}
    return ModelEvidence(
        provider=str(row["provider"]),
        model_version=str(row["model_version"]),
        signal_name=str(row["signal_name"]),
        direction_score=None if row["direction_score"] is None else float(row["direction_score"]),
        confidence=_confidence_pct(row["confidence"]),
        uncertainty=None if row["uncertainty"] is None else float(row["uncertainty"]),
        horizon=str(row["horizon"]),
        evidence_reference=str(row["evidence_reference"]),
        metadata=metadata,
    )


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
            """select symbol,direction,event_ts,action,candidate_action,score,confidence,model_version,expires_at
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

    candidate = str(row["candidate_action"] or row["action"] or "")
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
    """Load aligned VETO Core + Kronos and optional real FinGPT evidence.

    FinGPT is evidence-only and fail-open with respect to the canonical VETO/Kronos
    path: a missing feed, endpoint or inference response creates no FinGPT row.
    It never creates synthetic neutral evidence and never gets decision authority.
    """

    def __init__(
        self,
        pool: asyncpg.Pool,
        symbols: tuple[str, ...],
        *,
        interval_minutes: int = 5,
        lookback: int = 400,
        pred_len: int = 12,
        sample_count: int = 4,
        fingpt_max_documents: int = 8,
    ) -> None:
        if not symbols:
            raise ValueError("symbols are required")
        if interval_minutes <= 0 or lookback < 64 or pred_len <= 0 or sample_count <= 0:
            raise ValueError("invalid Kronos loader configuration")
        if not 1 <= fingpt_max_documents <= 20:
            raise ValueError("fingpt_max_documents must be within 1..20")
        self.pool = pool
        self.symbols = tuple(symbol.strip().upper() for symbol in symbols if symbol.strip())
        self.interval_minutes = interval_minutes
        self.lookback = lookback
        self.pred_len = pred_len
        self.sample_count = sample_count
        self.fingpt_max_documents = fingpt_max_documents
        self._last_fast_cycle: dict[str, int] = {}
        self._last_kronos_candle: dict[str, int] = {}
        self._last_fingpt_batch: dict[str, tuple[str, ...]] = {}
        self._kronos_cursor = 0
        registry = load_external_provider_registry()
        self.kronos = next(row for row in registry if row.provider == "KRONOS")
        self.fingpt = next(row for row in registry if row.provider == "FINGPT")
        self.horizon = _horizon_label(interval_minutes, pred_len)

    def _validate_provider(self) -> ExternalProviderConfig:
        row = self.kronos
        if not row.enabled:
            raise RuntimeError("VETO_KRONOS_ENABLED is false")
        if not (row.endpoint or "").strip():
            raise RuntimeError("VETO_KRONOS_ENDPOINT is required")
        return row

    async def _load_fingpt_evidence(self, symbol: str):
        provider = self.fingpt
        if not provider.enabled:
            return None
        endpoint = (provider.endpoint or "").strip()
        model_id = (provider.model_id or "").strip()
        if not endpoint or not model_id:
            print(
                f"multimodel-fingpt {symbol} disabled: "
                "VETO_FINGPT_ENDPOINT and VETO_FINGPT_MODEL_ID are required"
            )
            return None

        documents = await fetch_gdelt_narrative_documents(
            symbol,
            max_documents=self.fingpt_max_documents,
        )
        if not documents:
            print(f"multimodel-fingpt {symbol} skipped: no verified narrative documents")
            return None
        batch_key = tuple(sorted(row.source_reference for row in documents))
        if self._last_fingpt_batch.get(symbol) == batch_key:
            return None

        payload = build_fingpt_request_payload(symbol, documents, model_id=model_id)
        try:
            response = await call_external_inference(
                provider="FINGPT",
                endpoint=endpoint,
                payload=payload,
                timeout_seconds=provider.timeout_seconds,
                bearer_token=provider.api_token,
            )
            evidence = fingpt_batch_response_to_evidence(
                response.payload,
                symbol=symbol,
                documents=documents,
                horizon="24h",
            )
        except (ExternalInferenceError, KeyError, TypeError, ValueError) as exc:
            print(f"multimodel-fingpt {symbol} error: {type(exc).__name__}: {exc}")
            return None
        self._last_fingpt_batch[symbol] = batch_key
        return evidence

    async def _fast_evidence_row(
        self,
        symbol: str,
        *,
        cycle_key: int,
    ) -> MultimodelRuntimeInput | None:
        if self._last_fast_cycle.get(symbol) == cycle_key:
            return None
        now = datetime.now(timezone.utc)
        instrument_id = veto_instrument_id(symbol)
        veto_evidence = await load_veto_core_evidence(
            self.pool,
            symbol,
            horizon=self.horizon,
            now=now,
        )
        fingpt_evidence = await self._load_fingpt_evidence(symbol)
        recent_kronos = await load_recent_provider_evidence(
            self.pool,
            instrument_id,
            "KRONOS",
            now=now,
            max_age_seconds=RECENT_KRONOS_AGE_SECONDS,
        )
        if fingpt_evidence is None:
            fingpt_evidence = await load_recent_provider_evidence(
                self.pool,
                instrument_id,
                "FINGPT",
                now=now,
                max_age_seconds=RECENT_FINGPT_AGE_SECONDS,
            )

        evidence_rows: list[ModelEvidence] = []
        if veto_evidence is not None:
            evidence_rows.append(veto_evidence)
        if recent_kronos is not None:
            evidence_rows.append(recent_kronos)
        if fingpt_evidence is not None:
            evidence_rows.append(fingpt_evidence)
        self._last_fast_cycle[symbol] = cycle_key
        if not evidence_rows:
            return None
        return MultimodelRuntimeInput(
            instrument_id=instrument_id,
            observed_at=now,
            evidence=tuple(evidence_rows),
        )

    async def _kronos_evidence_row(
        self,
        symbol: str,
        candles,
        *,
        latest_ts: int,
    ) -> MultimodelRuntimeInput | None:
        if self._last_kronos_candle.get(symbol) == latest_ts:
            return None
        provider = self._validate_provider()
        payload = build_kronos_request_payload(
            symbol,
            candles,
            interval_minutes=self.interval_minutes,
            pred_len=self.pred_len,
            sample_count=self.sample_count,
        )
        evidence_reference = (
            f"public-closed-kline:{symbol}:{latest_ts}:{self.interval_minutes}m:{len(candles)}"
        )
        now = datetime.now(timezone.utc)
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
            self._last_kronos_candle[symbol] = latest_ts
            return None

        veto_evidence = await load_veto_core_evidence(
            self.pool,
            symbol,
            horizon=self.horizon,
            now=now,
        )
        fingpt_evidence = await load_recent_provider_evidence(
            self.pool,
            veto_instrument_id(symbol),
            "FINGPT",
            now=now,
            max_age_seconds=RECENT_FINGPT_AGE_SECONDS,
        )
        evidence_rows: list[ModelEvidence] = []
        if veto_evidence is not None:
            evidence_rows.append(veto_evidence)
        evidence_rows.append(kronos_evidence)
        if fingpt_evidence is not None:
            evidence_rows.append(fingpt_evidence)
        self._last_kronos_candle[symbol] = latest_ts
        return MultimodelRuntimeInput(
            instrument_id=veto_instrument_id(symbol),
            observed_at=now,
            evidence=tuple(evidence_rows),
        )

    async def __call__(self) -> tuple[MultimodelRuntimeInput, ...]:
        # Fast sensors must not depend on candle transport or Kronos latency.
        # Restore Core/FinGPT plus the most recent still-fresh Kronos reading first.
        rows: list[MultimodelRuntimeInput] = []
        cycle_key = int(datetime.now(timezone.utc).timestamp() // FAST_SENSOR_REFRESH_SECONDS)
        for symbol in self.symbols:
            try:
                fast_row = await self._fast_evidence_row(symbol, cycle_key=cycle_key)
                if fast_row is not None:
                    rows.append(fast_row)
            except Exception as exc:
                print(f"multimodel-fast {symbol} error: {type(exc).__name__}: {exc}")

        # Kronos has an independent candle/inference path. A transport failure here
        # never suppresses the canonical fast evidence rows above.
        prepared: list[tuple[str, object, int]] = []
        for symbol in self.symbols:
            try:
                candles = await fetch_closed_bybit_klines(
                    symbol,
                    interval_minutes=self.interval_minutes,
                    limit=self.lookback,
                )
            except Exception as exc:
                print(f"multimodel-kline {symbol} error: {type(exc).__name__}: {exc}")
                continue
            latest_ts = candles[-1].timestamp_ms
            prepared.append((symbol, candles, latest_ts))

        if prepared:
            count = len(prepared)
            for offset in range(count):
                index = (self._kronos_cursor + offset) % count
                symbol, candles, latest_ts = prepared[index]
                if self._last_kronos_candle.get(symbol) == latest_ts:
                    continue
                self._kronos_cursor = (index + 1) % count
                kronos_row = await self._kronos_evidence_row(
                    symbol,
                    candles,
                    latest_ts=latest_ts,
                )
                if kronos_row is not None:
                    rows.append(kronos_row)
                break

        return tuple(rows)

