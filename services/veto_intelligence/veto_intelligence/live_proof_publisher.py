from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping, Sequence
from math import isfinite

import asyncpg

from .kronos_market_data import veto_instrument_id

LIVE_PROOF_VERSION = "veto-live-proof-v2"
MAX_ADMISSION_AGE_SECONDS = 20.0
MAX_SAFETY_AGE_SECONDS = 15.0
MAX_MARKET_STATE_AGE_SECONDS = 15.0
CONFIDENCE_SHIFT_THRESHOLD = 5.0
WATCH_DELTA_THRESHOLD = 5.0

Decision = str


@dataclass(frozen=True, slots=True)
class CanonicalLiveSnapshot:
    symbol: str
    observed_at: datetime
    decision: Decision
    confidence: float | None
    summary_code: str
    reason_codes: tuple[str, ...]
    next_trigger: str | None
    evidence_coverage: float | None
    safety_verdict: str | None
    market_state: str | None
    factor_impacts: Mapping[str, float]
    model_context: Mapping[str, object]
    model_version: str | None
    source_long_event_ts: datetime | None
    source_short_event_ts: datetime | None
    source_reference: str


@dataclass(frozen=True, slots=True)
class PriorMonitoringState:
    source_reference: str | None
    decision: Decision | None
    confidence: float | None
    summary_code: str | None
    reason_codes: tuple[str, ...]
    next_trigger: str | None
    factor_impacts: Mapping[str, float]
    proof_slug: str | None


@dataclass(frozen=True, slots=True)
class WatchEvent:
    family: str
    event_code: str
    impact_delta: float
    current_value: float


def _dict_row(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, Mapping):
        return dict(value)
    try:
        return dict(value)
    except (TypeError, ValueError):
        return {}


def _json_object(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return {}
        return decoded if isinstance(decoded, Mapping) else {}
    return {}


def _text_array(value: Any) -> tuple[str, ...]:
    if value is None:
        return ()
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (TypeError, ValueError, json.JSONDecodeError):
            return ()
        value = decoded
    if isinstance(value, (list, tuple)):
        return tuple(item for item in value if isinstance(item, str) and item.strip())
    return ()


def _percentage(value: Any, maximum: float) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if isfinite(number) and 0 <= number <= maximum else None


def _confidence_pct(value: Any) -> float | None:
    number = _percentage(value, 1.0)
    return None if number is None else number * 100.0


def _coverage_pct(value: Any) -> float | None:
    return _percentage(value, 100.0)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _fresh(ts: datetime | None, now: datetime, max_age_seconds: float) -> bool:
    if ts is None:
        return False
    return -1.0 <= (now - _utc(ts)).total_seconds() <= max_age_seconds


def _market_state_publishable(state_name: str, data_quality_status: str) -> bool:
    if state_name not in {"READY", "WAIT", "OBSERVE", "VETO", "NO_DATA"}:
        return False
    allowed_quality = {"GOOD", "DEGRADED", "INVALID"} if state_name == "NO_DATA" else {"GOOD", "DEGRADED"}
    return data_quality_status in allowed_quality


def resolve_canonical_action(
    rows: Sequence[Mapping[str, Any]],
    effective_safety_verdict: str | None,
) -> tuple[Decision, Mapping[str, Any] | None, bool]:
    """Resolve the public decision strictly from canonical Admission `action` rows."""
    ordered = sorted(rows, key=lambda row: _utc(row["event_ts"]), reverse=True)
    if effective_safety_verdict in {"VETO", "HIGH_RISK"}:
        return "VETO", ordered[0] if ordered else None, False
    if not ordered:
        raise ValueError("at least one trusted Admission row is required")

    long_enter = next((row for row in ordered if str(row.get("action") or "").upper() == "ENTER_LONG"), None)
    short_enter = next((row for row in ordered if str(row.get("action") or "").upper() == "ENTER_SHORT"), None)
    if long_enter is not None and short_enter is not None:
        representative = max((long_enter, short_enter), key=lambda row: _utc(row["event_ts"]))
        return "WAIT", representative, True
    if long_enter is not None:
        return "ENTER_LONG", long_enter, False
    if short_enter is not None:
        return "ENTER_SHORT", short_enter, False

    veto_rows = [row for row in ordered if str(row.get("action") or "").upper() == "VETO"]
    if len(veto_rows) == len(ordered):
        return "VETO", veto_rows[0], False
    wait_rows = [row for row in ordered if str(row.get("action") or "").upper() == "WAIT"]
    return "WAIT", (wait_rows[0] if wait_rows else ordered[0]), False


def derive_summary_code(
    decision: Decision,
    representative: Mapping[str, Any] | None,
    effective_safety_verdict: str | None,
    *,
    conflict: bool,
) -> str:
    if effective_safety_verdict in {"VETO", "HIGH_RISK"}:
        return "MARKET_SAFETY_BLOCK"
    if conflict:
        return "CANONICAL_DIRECTION_CONFLICT"
    if representative is not None:
        hard = _text_array(representative.get("hard_vetoes"))
        reviews = _text_array(representative.get("review_reasons"))
        if hard:
            return hard[0]
        if reviews:
            return reviews[0]
    if decision in {"ENTER_LONG", "ENTER_SHORT"}:
        return "ADMISSION_CONFIRMED"
    return "WAIT_FOR_CONFIRMATION"


def classify_proof_event(snapshot: CanonicalLiveSnapshot, prior: PriorMonitoringState | None) -> str | None:
    if prior is None or prior.decision is None:
        return "SNAPSHOT_INITIAL"
    if snapshot.decision != prior.decision:
        return "DECISION_CHANGED"
    if snapshot.confidence is not None and prior.confidence is not None:
        if abs(snapshot.confidence - prior.confidence) >= CONFIDENCE_SHIFT_THRESHOLD:
            return "CONFIDENCE_SHIFT"
    if (
        snapshot.summary_code != prior.summary_code
        or snapshot.reason_codes != prior.reason_codes
        or snapshot.next_trigger != prior.next_trigger
    ):
        return "THESIS_UPDATED"
    return None


def derive_watch_events(current: Mapping[str, float], previous: Mapping[str, float]) -> tuple[WatchEvent, ...]:
    codes = {
        "microstructure": ("MARKET_STRUCTURE_SUPPORT_UP", "MARKET_STRUCTURE_SUPPORT_DOWN"),
        "crowding": ("DERIVATIVES_SUPPORT_UP", "DERIVATIVES_SUPPORT_DOWN"),
        "macro": ("MACRO_SUPPORT_UP", "MACRO_SUPPORT_DOWN"),
        "positioning": ("POSITIONING_SUPPORT_UP", "POSITIONING_SUPPORT_DOWN"),
        "liquidity_penalty": ("LIQUIDITY_RISK_RISING", "LIQUIDITY_RISK_EASING"),
        "event_penalty": ("EVENT_RISK_RISING", "EVENT_RISK_EASING"),
    }
    events: list[WatchEvent] = []
    for family, (up_code, down_code) in codes.items():
        if family not in current or family not in previous:
            continue
        delta = float(current[family]) - float(previous[family])
        if abs(delta) < WATCH_DELTA_THRESHOLD:
            continue
        events.append(
            WatchEvent(
                family=family,
                event_code=up_code if delta > 0 else down_code,
                impact_delta=round(delta, 3),
                current_value=round(float(current[family]), 3),
            )
        )
    return tuple(sorted(events, key=lambda row: abs(row.impact_delta), reverse=True))


def _bounded_factor_impacts(value: Any) -> dict[str, float]:
    source = _json_object(value)
    allowed = {
        "microstructure",
        "crowding",
        "macro",
        "positioning",
        "liquidity_penalty",
        "event_penalty",
    }
    result: dict[str, float] = {}
    for key in allowed:
        try:
            number = float(source[key])
        except (KeyError, TypeError, ValueError):
            continue
        if isfinite(number):
            result[key] = max(-100.0, min(100.0, number))
    return result


def _effective_safety_verdict(raw_verdict: str | None, market_state: str | None) -> str | None:
    verdict = (raw_verdict or "").upper() or None
    state = (market_state or "").upper() or None
    if state == "READY":
        return verdict
    if state == "OBSERVE" and verdict not in {"VETO", "HIGH_RISK"}:
        return "CAUTION"
    if state in {"NO_DATA", "VETO", "WAIT"}:
        return "VETO"
    return verdict


async def _load_model_context(conn: asyncpg.Connection, symbol: str, now: datetime) -> dict[str, object]:
    if not await conn.fetchval("select to_regclass('public.veto_multimodel_latest')"):
        return {}
    rows = await conn.fetch(
        """select distinct on (provider)
                  provider,observed_at,model_version,direction_score,confidence,uncertainty,horizon
             from public.veto_multimodel_latest
            where instrument_id=$1 and observed_at >= $2
            order by provider,observed_at desc""",
        veto_instrument_id(symbol),
        now.replace(microsecond=0) - timedelta(seconds=120),
    )
    providers: dict[str, object] = {}
    for raw in rows:
        row = _dict_row(raw)
        provider = str(row.get("provider") or "").upper()
        if not provider:
            continue
        providers[provider] = {
            "observed_at": _utc(row["observed_at"]).isoformat(),
            "model_version": str(row.get("model_version") or ""),
            "direction_score": None if row.get("direction_score") is None else float(row["direction_score"]),
            "confidence": _coverage_pct(row.get("confidence")),
            "uncertainty": None if row.get("uncertainty") is None else float(row["uncertainty"]),
            "horizon": str(row.get("horizon") or ""),
        }
    return {"providers": providers, "provider_count": len(providers), "authority": "EVIDENCE_ONLY"}


async def load_canonical_live_snapshot(
    conn: asyncpg.Connection,
    symbol: str,
    *,
    now: datetime | None = None,
) -> CanonicalLiveSnapshot | None:
    observed_now = _utc(now or datetime.now(timezone.utc))
    raw_admission_rows = await conn.fetch(
        """select symbol,direction,event_ts,action,candidate_action,score,confidence,evidence_coverage,
                  hard_vetoes,review_reasons,factors,reevaluate_when,model_version,expires_at
             from public.veto_trade_admission_latest
            where upper(symbol)=upper($1)
            order by event_ts desc""",
        symbol,
    )
    latest_by_direction: dict[str, dict[str, Any]] = {}
    for raw in raw_admission_rows:
        row = _dict_row(raw)
        if str(row.get("symbol") or "").upper() != symbol.upper():
            continue
        direction = str(row.get("direction") or "").lower()
        if direction in {"long", "short"}:
            latest_by_direction.setdefault(direction, row)
    trusted_rows: list[dict[str, Any]] = []
    for direction, row in latest_by_direction.items():
        event_ts, expires_at = row.get("event_ts"), row.get("expires_at")
        if not isinstance(event_ts, datetime) or not isinstance(expires_at, datetime):
            continue
        action = row.get("action")
        if (not _fresh(event_ts, observed_now, MAX_ADMISSION_AGE_SECONDS)
                or _utc(expires_at) <= max(observed_now, _utc(event_ts))
                or _confidence_pct(row.get("confidence")) is None
                or _coverage_pct(row.get("evidence_coverage")) is None
                or _coverage_pct(row.get("score")) is None
                or not row.get("model_version")
                or action not in {"ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"}):
            continue
        if any(not isinstance(row.get(name), (list, tuple))
               or any(not isinstance(value, str) for value in row[name])
               for name in ("hard_vetoes", "review_reasons", "reevaluate_when")):
            continue
        factors = row.get("factors")
        if isinstance(factors, str):
            try:
                factors = json.loads(factors)
            except (TypeError, ValueError):
                continue
        if not isinstance(factors, Mapping):
            continue
        if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value) for value in factors.values()):
            continue
        if action.startswith("ENTER") and (action != "ENTER_" + direction.upper()
                or row.get("hard_vetoes") or row.get("review_reasons")):
            continue
        trusted_rows.append(row)

    raw_safety = await conn.fetchrow(
        """select symbol,event_ts,safety_score,verdict,reasons,reevaluate_when,model_version
             from public.veto_market_safety_latest
            where upper(symbol)=upper($1)
            limit 1""",
        symbol,
    )
    raw_market_state = await conn.fetchrow(
        """select symbol,event_ts,market_state,safety_verdict,confidence,data_quality_score,data_quality_status,reasons,reevaluate_when
             from public.veto_market_state_latest
            where upper(symbol)=upper($1)
            limit 1""",
        symbol,
    )
    safety = _dict_row(raw_safety)
    market_state = _dict_row(raw_market_state)
    if (not safety or not market_state
            or str(safety.get("symbol") or "").upper() != symbol.upper()
            or str(market_state.get("symbol") or "").upper() != symbol.upper()):
        return None
    if not isinstance(safety.get("event_ts"), datetime) or not _fresh(safety["event_ts"], observed_now, MAX_SAFETY_AGE_SECONDS):
        return None
    if not isinstance(market_state.get("event_ts"), datetime) or not _fresh(market_state["event_ts"], observed_now, MAX_MARKET_STATE_AGE_SECONDS):
        return None

    state_name = str(market_state.get("market_state") or "NO_DATA").upper()
    raw_verdict = str(safety.get("verdict") or "").upper()
    data_quality_status = str(market_state.get("data_quality_status") or "").upper()
    if (not _market_state_publishable(state_name, data_quality_status)
            or raw_verdict not in {"CLEAN", "CAUTION", "HIGH_RISK", "VETO"}
            or _coverage_pct(safety.get("safety_score")) is None
            or _coverage_pct(market_state.get("data_quality_score")) is None):
        return None
    blocked = raw_verdict in {"VETO", "HIGH_RISK"} or state_name in {"VETO", "NO_DATA"}
    waiting = state_name in {"WAIT", "OBSERVE"}
    representative: Mapping[str, Any] = {}
    effective_safety = _effective_safety_verdict(raw_verdict, state_name)
    if blocked or waiting:
        decision = "VETO" if blocked else "WAIT"
        if state_name == "NO_DATA":
            summary = "MARKET_STATE_NO_DATA"
        elif raw_verdict in {"VETO", "HIGH_RISK"}:
            summary = "MARKET_SAFETY_BLOCK"
        else:
            summary = "MARKET_STATE_" + state_name
        source_ts = safety["event_ts"] if raw_verdict in {"VETO", "HIGH_RISK"} else market_state["event_ts"]
        gate_source = safety if raw_verdict in {"VETO", "HIGH_RISK"} else market_state
        reason_codes = tuple(dict.fromkeys((summary, *_text_array(gate_source.get("reasons")))))
        next_triggers = _text_array(gate_source.get("reevaluate_when"))
        model_version = str(gate_source.get("model_version") or "") or None
    else:
        if not trusted_rows:
            return None
        decision, representative, conflict = resolve_canonical_action(trusted_rows, raw_verdict)
        # The ledger only accepts actual engine states. A conflicting observation
        # is unavailable, so do not publish an invented WAIT or retain its confidence.
        if conflict or representative is None:
            return None
        summary = derive_summary_code(decision, representative, raw_verdict, conflict=False)
        reason_codes = tuple(dict.fromkeys((*_text_array(representative.get("hard_vetoes")),
                                           *_text_array(representative.get("review_reasons")))))
        next_triggers = _text_array(representative.get("reevaluate_when"))
        source_ts = representative["event_ts"]
        model_version = str(representative.get("model_version") or "") or None
    row_by_direction = {str(row.get("direction") or "").lower(): row for row in trusted_rows}
    long_ts = row_by_direction.get("long", {}).get("event_ts")
    short_ts = row_by_direction.get("short", {}).get("event_ts")
    source_reference = "|".join([
        f"decision:{symbol.upper()}:{_utc(source_ts).isoformat()}:{decision}",
        f"safety:{_utc(safety['event_ts']).isoformat()}:{effective_safety}",
        f"state:{_utc(market_state['event_ts']).isoformat()}:{state_name}",
    ])
    model_context = await _load_model_context(conn, symbol, observed_now)
    return CanonicalLiveSnapshot(
        symbol=symbol.upper(), observed_at=_utc(source_ts), decision=decision,
        confidence=_confidence_pct(representative.get("confidence")),
        summary_code=summary, reason_codes=reason_codes,
        next_trigger=next_triggers[0] if next_triggers else None,
        evidence_coverage=_coverage_pct(representative.get("evidence_coverage")),
        safety_verdict=effective_safety, market_state=state_name,
        factor_impacts=_bounded_factor_impacts(representative.get("factors")),
        model_context=model_context, model_version=model_version,
        source_long_event_ts=_utc(long_ts) if isinstance(long_ts, datetime) else None,
        source_short_event_ts=_utc(short_ts) if isinstance(short_ts, datetime) else None,
        source_reference=source_reference,
    )


async def _load_prior_state(conn: asyncpg.Connection, symbol: str) -> PriorMonitoringState | None:
    raw = await conn.fetchrow(
        """select last_source_reference,last_decision,last_confidence,last_summary_code,last_reason_codes,
                  last_next_trigger,last_factor_impacts,last_proof_slug
             from public.veto_live_monitoring_status
            where symbol=$1""",
        symbol.upper(),
    )
    row = _dict_row(raw)
    if not row:
        return None
    return PriorMonitoringState(
        source_reference=str(row.get("last_source_reference") or "") or None,
        decision=None if row.get("last_decision") is None else str(row["last_decision"]),
        confidence=None if row.get("last_confidence") is None else float(row["last_confidence"]),
        summary_code=None if row.get("last_summary_code") is None else str(row["last_summary_code"]),
        reason_codes=_text_array(row.get("last_reason_codes")),
        next_trigger=None if row.get("last_next_trigger") is None else str(row["last_next_trigger"]),
        factor_impacts={key: float(value) for key, value in _json_object(row.get("last_factor_impacts")).items()},
        proof_slug=None if row.get("last_proof_slug") is None else str(row["last_proof_slug"]),
    )


def _fingerprint(*parts: object) -> str:
    payload = "|".join(str(part) for part in parts)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _proof_slug(snapshot: CanonicalLiveSnapshot, fingerprint: str) -> str:
    stamp = snapshot.observed_at.strftime("%Y%m%d-%H%M%S")
    return f"{snapshot.symbol.lower()}-{stamp}-{fingerprint[:10]}"


async def publish_symbol_snapshot(pool: asyncpg.Pool, symbol: str) -> CanonicalLiveSnapshot | None:
    async with pool.acquire() as conn:
        async with conn.transaction():
            snapshot = await load_canonical_live_snapshot(conn, symbol)
            if snapshot is None:
                return None
            prior = await _load_prior_state(conn, snapshot.symbol)
            if prior is not None and prior.source_reference == snapshot.source_reference:
                return snapshot

            event_kind = classify_proof_event(snapshot, prior)
            watch_events = derive_watch_events(snapshot.factor_impacts, prior.factor_impacts if prior else {})
            previous_proof_slug = prior.proof_slug if prior else None
            current_event_proof_slug: str | None = None

            if event_kind is not None:
                confidence_key = -1.0 if snapshot.confidence is None else round(snapshot.confidence, 3)
                event_fingerprint = _fingerprint(
                    LIVE_PROOF_VERSION,
                    snapshot.symbol,
                    snapshot.source_reference,
                    event_kind,
                    snapshot.decision,
                    confidence_key,
                    snapshot.summary_code,
                )
                current_event_proof_slug = _proof_slug(snapshot, event_fingerprint)
                await conn.execute(
                    """insert into public.veto_live_decision_history(
                         proof_slug,event_fingerprint,symbol,observed_at,event_kind,decision,previous_decision,
                         confidence,previous_confidence,summary_code,reason_codes,next_trigger,evidence_coverage,
                         safety_verdict,market_state,factor_impacts,model_context,model_version,
                         source_long_event_ts,source_short_event_ts,source_reference
                       ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20,$21)
                       on conflict(event_fingerprint) do nothing""",
                    current_event_proof_slug,
                    event_fingerprint,
                    snapshot.symbol,
                    snapshot.observed_at,
                    event_kind,
                    snapshot.decision,
                    None if prior is None else prior.decision,
                    snapshot.confidence,
                    None if prior is None else prior.confidence,
                    snapshot.summary_code,
                    list(snapshot.reason_codes),
                    snapshot.next_trigger,
                    snapshot.evidence_coverage,
                    snapshot.safety_verdict,
                    snapshot.market_state,
                    json.dumps(dict(snapshot.factor_impacts), separators=(",", ":")),
                    json.dumps(dict(snapshot.model_context), separators=(",", ":")),
                    snapshot.model_version,
                    snapshot.source_long_event_ts,
                    snapshot.source_short_event_ts,
                    snapshot.source_reference,
                )

            for watch in watch_events[:6]:
                watch_fingerprint = _fingerprint(
                    LIVE_PROOF_VERSION,
                    snapshot.symbol,
                    snapshot.source_reference,
                    watch.family,
                    watch.event_code,
                    watch.impact_delta,
                )
                await conn.execute(
                    """insert into public.veto_live_watch_events(
                         watch_fingerprint,symbol,observed_at,family,event_code,impact_delta,current_value,proof_slug,source_reference
                       ) values($1,$2,$3,$4,$5,$6,$7,$8,$9)
                       on conflict(watch_fingerprint) do nothing""",
                    watch_fingerprint,
                    snapshot.symbol,
                    snapshot.observed_at,
                    watch.family,
                    watch.event_code,
                    watch.impact_delta,
                    watch.current_value,
                    current_event_proof_slug,
                    snapshot.source_reference,
                )

            last_proof_slug = current_event_proof_slug or previous_proof_slug
            await conn.execute(
                """insert into public.veto_live_monitoring_status(
                     symbol,monitoring_started_at,last_observed_at,last_source_reference,evaluations_seen,proof_events_seen,
                     last_decision,last_confidence,last_summary_code,last_reason_codes,last_next_trigger,last_factor_impacts,
                     last_proof_slug,updated_at
                   ) values($1,$2,$2,$3,1,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,now())
                   on conflict(symbol) do update set
                     last_observed_at=excluded.last_observed_at,
                     last_source_reference=excluded.last_source_reference,
                     evaluations_seen=public.veto_live_monitoring_status.evaluations_seen + 1,
                     proof_events_seen=public.veto_live_monitoring_status.proof_events_seen + excluded.proof_events_seen,
                     last_decision=excluded.last_decision,
                     last_confidence=excluded.last_confidence,
                     last_summary_code=excluded.last_summary_code,
                     last_reason_codes=excluded.last_reason_codes,
                     last_next_trigger=excluded.last_next_trigger,
                     last_factor_impacts=excluded.last_factor_impacts,
                     last_proof_slug=coalesce(excluded.last_proof_slug,public.veto_live_monitoring_status.last_proof_slug),
                     updated_at=now()""",
                snapshot.symbol,
                snapshot.observed_at,
                snapshot.source_reference,
                1 if event_kind is not None else 0,
                snapshot.decision,
                snapshot.confidence,
                snapshot.summary_code,
                list(snapshot.reason_codes),
                snapshot.next_trigger,
                json.dumps(dict(snapshot.factor_impacts), separators=(",", ":")),
                last_proof_slug,
            )
            return snapshot


async def publish_live_proof_once(
    pool: asyncpg.Pool,
    symbols: Sequence[str],
) -> tuple[CanonicalLiveSnapshot, ...]:
    rows: list[CanonicalLiveSnapshot] = []
    failed: list[str] = []
    for symbol in symbols:
        try:
            snapshot = await publish_symbol_snapshot(pool, symbol)
        except Exception as exc:
            failed.append(symbol)
            print(f"live-proof {symbol} error: {type(exc).__name__}: {exc}")
            continue
        if snapshot is not None:
            rows.append(snapshot)
    # A missing/invalid snapshot is normal (fail closed), but an actual query
    # exception must trigger the projection worker's bounded overload cooldown.
    if failed:
        raise RuntimeError(f"LIVE_PROOF_PARTIAL_FAILURE: {len(failed)}/{len(symbols)} symbols")
    return tuple(rows)
