"""Bounded per-symbol pipeline incident detection.

Observational only: never restarts workers, modifies markets, creates orders, or
relaxes freshness gates. Uses durable health rows; no exchange credentials.
"""
from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Mapping, Sequence

import asyncpg


STAGES = ("orderbook", "features", "market", "decision")
DEGRADED_BY_STAGE = {
    "orderbook": "SOURCE_CHECKPOINT_NOT_CURRENT",
    "features": "SCORING_NOT_CURRENT",
    "market": "MARKET_STATE_NOT_CURRENT",
    "decision": "DECISION_NOT_CURRENT",
}
INTERRUPTION_CONFIRM_SECONDS = 60
RECOVERY_CONFIRM_SECONDS = 30
HEALTH_PROJECTION_MAX_AGE_SECONDS = 15
SCAN_INTERVAL_SECONDS = 20
SCAN_TIMEOUT_SECONDS = 10


def _timestamp(value: object) -> datetime | None:
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is None:
        return None
    return value.astimezone(timezone.utc)


def classify_asset_health(
    observations: Mapping[str, Mapping[str, object]],
    now: datetime,
) -> str | None:
    """Return CURRENT, a source-specific stage code, or None if unobservable.

    A missing persisted row is evidence for the stage gap when the other
    projections are sufficiently recent. A stale or unreachable health
    *projection* is unknown, never confirmation of recovery.
    """
    if now.tzinfo is None:
        raise ValueError("UTC-aware observation clock required")
    stages = [observations.get(stage) for stage in STAGES]
    valid_projection_times = [
        _timestamp(row.get("updated_at"))
        for row in stages
        if row is not None
    ]
    if not valid_projection_times or any(
        seen is None or (now-seen).total_seconds() > HEALTH_PROJECTION_MAX_AGE_SECONDS
        or (seen-now).total_seconds() > 1
        for seen in valid_projection_times
    ):
        return None
    for stage, row in zip(STAGES, stages):
        if row is None:
            return DEGRADED_BY_STAGE[stage]
        observed = _timestamp(row.get("observed_at"))
        sla = row.get("stale_after_seconds")
        if not isinstance(sla, int) or isinstance(sla, bool) or sla <= 0:
            return DEGRADED_BY_STAGE[stage]
        current = (
            row.get("status") == "LIVE"
            and observed is not None
            and -1 <= (now-observed).total_seconds() <= sla
        )
        if not current:
            return DEGRADED_BY_STAGE[stage]
    return "CURRENT"


@dataclass(frozen=True)
class PipelineTransition:
    symbol: str
    previous_stage: str
    stage: str
    event_type: str

    @property
    def severity(self) -> str:
        return "INFO" if self.stage == "CURRENT" else "WARN"


@dataclass
class PipelineIncidentTracker:
    confirmed: dict[str, str] = field(default_factory=dict)
    pending: dict[str, tuple[str, datetime]] = field(default_factory=dict)

    def observe(self, symbol: str, stage: str | None, now: datetime) -> list[PipelineTransition]:
        """Debounced transition: one persisted event per stable stage change."""
        if stage is None:
            self.pending.pop(symbol, None)
            return []
        previous = self.confirmed.get(symbol, "CURRENT")
        if stage == previous:
            self.pending.pop(symbol, None)
            return []
        candidate = self.pending.get(symbol)
        if candidate is None or candidate[0] != stage or now < candidate[1]:
            self.pending[symbol] = (stage, now)
            return []
        min_seconds = RECOVERY_CONFIRM_SECONDS if stage == "CURRENT" else INTERRUPTION_CONFIRM_SECONDS
        if (now - candidate[1]).total_seconds() < min_seconds:
            return []
        self.confirmed[symbol] = stage
        self.pending.pop(symbol, None)
        kind = (
            "PIPELINE_RECOVERED" if stage == "CURRENT"
            else "PIPELINE_STAGE_CHANGED" if previous != "CURRENT"
            else "PIPELINE_INTERRUPTED"
        )
        return [PipelineTransition(symbol, previous, stage, kind)]

    def copy(self) -> PipelineIncidentTracker:
        return PipelineIncidentTracker(dict(self.confirmed), dict(self.pending))


def _runtime_event_args(worker_id: str, event: PipelineTransition) -> tuple[object, ...]:
    # metadata is kept private in veto.runtime_incidents; the existing trigger
    # copies a sanitized public incident row. No external keys or raw prices.
    detail = f"Pipeline {event.symbol}: {event.stage} (was {event.previous_stage})"
    metadata = json.dumps({
        "symbol": event.symbol,
        "stage": event.stage,
        "previous_stage": event.previous_stage,
        "source": "public.veto_data_health_latest",
        "automated_action": "OBSERVED_ONLY",
    })
    return (
        worker_id, event.severity, event.event_type,
        "HEALTHY" if event.previous_stage == "CURRENT" else "DEGRADED",
        "HEALTHY" if event.stage == "CURRENT" else "DEGRADED",
        detail, metadata,
    )


async def _bootstrap_confirmed(conn: asyncpg.Connection, symbols: Sequence[str]) -> dict[str, str]:
    # Last transition persists across restarts so a rolling deploy does not
    # create a duplicate OPEN event for a previously reported interruption.
    records = await conn.fetch(
        """select distinct on (metadata->>'symbol')
            metadata->>'symbol' as symbol,
            metadata->>'stage' as stage
          from veto.runtime_incidents
          where event_type in ('PIPELINE_INTERRUPTED','PIPELINE_STAGE_CHANGED','PIPELINE_RECOVERED')
            and metadata->>'symbol'=any($1::text[])
          order by metadata->>'symbol',id desc""",
        list(symbols),
    )
    permitted = set(DEGRADED_BY_STAGE.values()) | {"CURRENT"}
    return {
        row["symbol"]: row["stage"]
        for row in records
        if row["symbol"] in symbols and row["stage"] in permitted
    }


async def scan_pipeline_incidents(
    pool: asyncpg.Pool,
    symbols: Sequence[str],
    worker_id: str,
    tracker: PipelineIncidentTracker,
) -> PipelineIncidentTracker:
    """Atomic event write + state advancement, keeping last trusted state on DB failures."""
    async with pool.acquire(timeout=6) as conn:
        fetched = await conn.fetch(
            """select dataset,instrument_id,status,observed_at,updated_at,stale_after_seconds
                 from public.veto_data_health_latest
                where dataset=any($1::text[]) and instrument_id=any($2::text[])""",
            list(STAGES), list(symbols),
        )
        now = datetime.now(timezone.utc)
        observations: dict[str, dict[str, dict[str, object]]] = {}
        for row in fetched:
            observations.setdefault(row["instrument_id"], {})[row["dataset"]] = dict(row)
        proposed = tracker.copy()
        events: list[PipelineTransition] = []
        for symbol in symbols:
            diagnosis = classify_asset_health(observations.get(symbol, {}), now)
            events.extend(proposed.observe(symbol, diagnosis, now))
        if events:
            async with conn.transaction():
                for event in events:
                    await conn.execute(
                        """insert into veto.runtime_incidents
                           (worker_id,severity,event_type,previous_status,current_status,detail,metadata)
                           values($1,$2,$3,$4,$5,$6,$7::jsonb)""",
                        *_runtime_event_args(worker_id, event),
                    )
            print(json.dumps({
                "pipeline": "incident_intelligence",
                "events": [
                    {"asset": e.symbol, "from": e.previous_stage, "to": e.stage, "type": e.event_type}
                    for e in events
                ],
                "execution_authority": False,
            }))
        return proposed


async def pipeline_incident_loop(
    pool: asyncpg.Pool, symbols: Sequence[str], worker_id: str,
    *, interval_seconds: int = SCAN_INTERVAL_SECONDS,
) -> None:
    """Observe a durable state machine with bounded, non-invasive DB reads."""
    if not symbols:
        return
    tracker = PipelineIncidentTracker()
    initialized = False
    await asyncio.sleep(interval_seconds)
    while True:
        try:
            async with asyncio.timeout(SCAN_TIMEOUT_SECONDS):
                if not initialized:
                    async with pool.acquire(timeout=6) as conn:
                        tracker.confirmed.update(await _bootstrap_confirmed(conn, symbols))
                    initialized = True
                tracker = await scan_pipeline_incidents(pool, symbols, worker_id, tracker)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # A DB outage is not evidence of market recovery; do not auto-restart
            # workers or affect already published risk/admission controls.
            print(json.dumps({
                "pipeline": "incident_intelligence", "state": "UNKNOWN",
                "error_type": type(exc).__name__, "retry_seconds": interval_seconds,
            }))
        await asyncio.sleep(interval_seconds)
