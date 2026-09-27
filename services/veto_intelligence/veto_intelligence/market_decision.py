from __future__ import annotations

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

import asyncpg


MARKET_DIRECTIONAL_SCHEMA_VERSION = "market-directional-decision-v2"
MARKET_DIRECTIONAL_CALCULATION_VERSION = "market-directional-outcome-v2"
MARKET_DIRECTIONAL_HORIZONS = (
    ("5s", timedelta(seconds=5)),
    ("30s", timedelta(seconds=30)),
    ("5m", timedelta(minutes=5)),
    ("15m", timedelta(minutes=15)),
    ("30m", timedelta(minutes=30)),
    ("1h", timedelta(hours=1)),
    ("4h", timedelta(hours=4)),
    ("24h", timedelta(hours=24)),
)


def _json(value: object) -> str:
    return json.dumps(value, separators=(",", ":"), sort_keys=True, default=str)


def _edge_sign(value: object) -> str | None:
    if value is None:
        return None
    try:
        return "POSITIVE" if float(value) > 0 else "NON_POSITIVE"
    except (TypeError, ValueError):
        return None


@dataclass(frozen=True, slots=True)
class MarketDirectionalDecision:
    instrument_id: str
    direction: str
    public_decision: str
    candidate_decision: str
    reference_price: float
    confidence: float
    valid_until: datetime
    model_version: str
    feature_schema_version: str
    market_type: str
    market_state: str
    regime: str
    regime_probabilities: dict[str, float]
    market_safety: dict[str, Any]
    data_quality: dict[str, Any]
    event_risk: dict[str, Any]
    execution_analysis: dict[str, Any]
    evidence: list[dict[str, Any]]
    counter_evidence: list[str]
    risks: list[str]
    expected_value: dict[str, Any]
    portfolio_context: dict[str, Any]
    raw_lineage_references: tuple[str, ...]
    feature_snapshot_reference: str
    source_timestamps: dict[str, str]
    directional_hypotheses: tuple[dict[str, Any], ...] = ()
    multimodel_evidence_references: tuple[str, ...] = ()

    @property
    def fingerprint(self) -> str:
        # This is deliberately semantic, not tick-level: a price wiggle does not
        # rewrite the public decision history. A new immutable version appears
        # only if VETO changes its action or the material reasoning boundary.
        material = {
            "instrument_id": self.instrument_id,
            "direction": self.direction,
            "public_decision": self.public_decision,
            "candidate_decision": self.candidate_decision,
            # Exact hypothesis values are immutable evidence, but they are not
            # version boundaries. Otherwise a sub-bps microstructure wobble
            # would manufacture a new public decision every score tick.
            "directional_hypotheses": [
                {
                    "direction": item.get("direction"),
                    "public_decision": item.get("public_decision"),
                    "candidate_decision": item.get("candidate_decision"),
                    "net_edge_sign": _edge_sign(item.get("net_edge_bps")),
                    "hard_vetoes": sorted(str(value) for value in item.get("hard_vetoes", ())),
                }
                for item in self.directional_hypotheses
            ],
            # Regime, safety and data-quality observations remain immutable
            # evidence on each emitted decision. Transient CAUTION/DEGRADED
            # telemetry must not manufacture new versions while the actual
            # action and hard gate are unchanged. A material safety/data-quality
            # block is represented in hard_vetoes and therefore does version.
            "hard_vetoes": sorted(str(item) for item in self.risks),
            # required_edge_bps is a live execution threshold, retained in
            # evidence but deliberately not a decision-version boundary.
            "net_edge_sign": (
                None
                if self.expected_value.get("net_edge_bps") is None
                else (
                    "POSITIVE"
                    if float(self.expected_value["net_edge_bps"]) > 0
                    else "NON_POSITIVE"
                )
            ),
        }
        return hashlib.sha256(_json(material).encode()).hexdigest()


async def persist_market_directional_decisions(
    connection: asyncpg.Connection,
    candidates: list[MarketDirectionalDecision],
    *,
    created_at: datetime,
) -> list[str]:
    """Append public VETO market decisions with bounded database round-trips.

    The caller owns the transaction containing the source trade-admission
    observation. Repeated identical states are intentionally skipped; a changed
    semantic fingerprint creates a new immutable version that supersedes the
    preceding record for that instrument/direction. Fetching, inserting records
    and queuing outcomes are each batched so the public proof chain cannot
    serialize the realtime scoring loop over inter-region latency.
    """
    latest_by_key: dict[tuple[str, str], asyncpg.Record] = {}
    unique_candidates: dict[tuple[str, str], MarketDirectionalDecision] = {
        (candidate.instrument_id, candidate.direction): candidate
        for candidate in candidates
    }
    if not unique_candidates:
        return []

    keys = tuple(unique_candidates)
    latest_rows = await connection.fetch(
        """with requested(instrument_id,direction) as (
             select * from unnest($1::text[],$2::text[])
           ), ranked as (
             select d.decision_id::text,d.decision_version,d.decision_fingerprint,
                    d.instrument_id,d.direction,
                    row_number() over (
                      partition by d.instrument_id,d.direction
                      order by d.created_at desc
                    ) as row_number
               from veto.decision_records d
               join requested r
                 on r.instrument_id=d.instrument_id and r.direction=d.direction
              where d.decision_kind='MARKET_DIRECTIONAL'
           )
           select * from ranked where row_number=1""",
        [instrument_id for instrument_id, _ in keys],
        [direction for _, direction in keys],
    )
    latest_by_key = {
        (row["instrument_id"], row["direction"]): row for row in latest_rows
    }

    inserted: list[str] = []
    records: list[tuple[object, ...]] = []
    job_rows: list[tuple[str, str, datetime]] = []
    for key, candidate in unique_candidates.items():
        latest = latest_by_key.get(key)
        fingerprint = candidate.fingerprint
        if latest is not None and latest["decision_fingerprint"] == fingerprint:
            continue
        decision_id = str(uuid.uuid4())
        supersedes = None if latest is None else str(latest["decision_id"])
        version = 1 if latest is None else int(latest["decision_version"]) + 1
        records.append((
            decision_id,
            supersedes,
            version,
            candidate.instrument_id,
            candidate.direction,
            candidate.reference_price,
            candidate.public_decision,
            candidate.confidence,
            _json({
                "overall": candidate.confidence,
                "kind": "MARKET_DIRECTIONAL",
                "candidate_decision": candidate.candidate_decision,
                "data_quality_score": candidate.data_quality.get("score"),
            }),
            _json(candidate.expected_value),
            _json(candidate.regime_probabilities),
            _json({
                "market_state": candidate.market_state,
                "market_type": candidate.market_type,
                "reference_price": candidate.reference_price,
            }),
            _json(candidate.data_quality),
            _json(candidate.event_risk),
            _json(candidate.execution_analysis),
            _json(candidate.portfolio_context),
            _json(candidate.evidence),
            _json(candidate.counter_evidence),
            _json(candidate.risks),
            candidate.feature_snapshot_reference,
            list(candidate.raw_lineage_references),
            MARKET_DIRECTIONAL_SCHEMA_VERSION,
            candidate.model_version,
            MARKET_DIRECTIONAL_CALCULATION_VERSION,
            created_at,
            candidate.valid_until,
            fingerprint,
            candidate.market_type,
            candidate.market_state,
            candidate.regime,
            _json(candidate.market_safety),
            candidate.data_quality.get("score"),
            candidate.feature_schema_version,
            list(candidate.multimodel_evidence_references),
            _json(candidate.source_timestamps),
        ))
        job_rows.extend(
            (
                f"{decision_id}:{horizon}:{MARKET_DIRECTIONAL_CALCULATION_VERSION}",
                _json({"decision_id": decision_id, "horizon": horizon}),
                created_at + duration,
            )
            for horizon, duration in MARKET_DIRECTIONAL_HORIZONS
        )
        inserted.append(decision_id)

    if not records:
        return []
    await connection.executemany(
        """insert into veto.decision_records(
             decision_id,supersedes_decision_id,decision_version,
             instrument_id,direction,entry,stop,target,position_size,
             horizon,strategy_tag,decision,confidence,confidence_components,
             expected_value,regime_probabilities,market_context,data_quality,
             event_risk,execution_analysis,portfolio_effect,evidence,
             counter_evidence,risks,feature_snapshot_reference,
             raw_lineage_references,schema_version,model_version,
             calculation_version,privacy_scope,created_at,expires_at,
             decision_kind,decision_fingerprint,market_type,market_state,
             regime,market_safety,data_quality_score,feature_schema_version,
             multimodel_evidence_references,source_timestamps
           ) values(
             $1::uuid,$2::uuid,$3,$4,$5,$6,null,null,null,
             'multi_horizon','public-market-admission',$7,$8,$9::jsonb,
             $10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,
             $15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,$19::jsonb,
             $20,$21,$22,$23,$24,'VETO_DERIVED',$25,$26,
             'MARKET_DIRECTIONAL',$27,$28,$29,$30,$31::jsonb,$32,
             $33,$34,$35::jsonb
           )""",
        records,
    )
    await connection.executemany(
        """insert into veto.background_jobs(
             queue,job_type,idempotency_key,payload,available_at
           ) values('outcomes','MEASURE_DECISION_OUTCOME',$1,$2::jsonb,$3)
           on conflict(queue,idempotency_key) do nothing""",
        job_rows,
    )
    return inserted
