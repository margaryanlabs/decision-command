"""Read-only, opt-in ClickHouse reader for future *available-at* research vintages.

Refuses silently substituted legacy tables. Those currently store event time
but not enough first-publication timestamps to prove out-of-sample availability.
This module does not connect automatically to the runtime scorer or bot.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx

from .belief_data_contract import ResearchFeatureVintage, ResearchRegimeVintage

from .belief_capture_journal import verified_captures

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False

_FEATURES = """
select instrument_id, horizon, episode_id, feature_name, domain,
       feature_value, observed_at, available_at, lineage_reference,
       calculation_version, quality_index
from research_feature_vintages
where instrument_id = {instrument:String}
  and horizon = {horizon:String}
  and observed_at >= parseDateTime64BestEffort({start:String}, 3, 'UTC')
  and observed_at <= parseDateTime64BestEffort({cutoff:String}, 3, 'UTC')
  and available_at <= parseDateTime64BestEffort({cutoff:String}, 3, 'UTC')
order by episode_id, observed_at, available_at
limit {limit:UInt64}
format JSONEachRow
"""

_REGIMES = """
select instrument_id, horizon, episode_id, primary_regime,
       observed_at, available_at, model_version, feature_snapshot_reference
from research_regime_vintages
where instrument_id = {instrument:String}
  and horizon = {horizon:String}
  and observed_at >= parseDateTime64BestEffort({start:String}, 3, 'UTC')
  and observed_at <= parseDateTime64BestEffort({cutoff:String}, 3, 'UTC')
  and available_at <= parseDateTime64BestEffort({cutoff:String}, 3, 'UTC')
order by episode_id, observed_at, available_at
limit {limit:UInt64}
format JSONEachRow
"""


@dataclass(frozen=True)
class ResearchVintages:
    features: tuple[ResearchFeatureVintage, ...]
    regimes: tuple[ResearchRegimeVintage, ...]
    source: str = "CLICKHOUSE_RESEARCH_VINTAGES_ONLY"
    production_decision_authority: bool = False


@dataclass(frozen=True)
class BeliefVintageReader:
    endpoint: str
    database: str
    username: str
    password: str

    async def fetch_window(
        self,
        *,
        instrument_id: str,
        horizon: str,
        start: datetime,
        cutoff: datetime,
        maximum_rows_per_table: int = 100_000,
    ) -> ResearchVintages:
        """Bounded temporal slice; no latest-value lookups or retrospective repairs."""
        if not self.endpoint.startswith(("https://", "http://")):
            raise ValueError("an explicit ClickHouse HTTP(S) endpoint is required")
        if not self.database or not self.database.replace("_", "").isalnum():
            raise ValueError("invalid ClickHouse database")
        if not instrument_id.strip() or not horizon.strip():
            raise ValueError("exact instrument and horizon are required")
        if maximum_rows_per_table < 1 or maximum_rows_per_table > 100_000:
            raise ValueError("maximum_rows_per_table outside safe range")
        for value, label in ((start, "start"), (cutoff, "cutoff")):
            if value.tzinfo is None or value.utcoffset() is None:
                raise ValueError(f"{label} must have a timezone")
        if start >= cutoff:
            raise ValueError("start must precede cutoff")
        params = {
            "database": self.database,
            "param_instrument": instrument_id,
            "param_horizon": horizon,
            "param_start": start.astimezone(timezone.utc).isoformat(),
            "param_cutoff": cutoff.astimezone(timezone.utc).isoformat(),
            "param_limit": str(maximum_rows_per_table + 1),
        }
        async with httpx.AsyncClient(
            auth=(self.username, self.password), timeout=20.0,
        ) as client:
            features = await _query(client, self.endpoint, params, _FEATURES)
            regimes = await _query(client, self.endpoint, params, _REGIMES)
        if len(features) > maximum_rows_per_table or len(regimes) > maximum_rows_per_table:
            raise ValueError("truncated research history: increase bounded window or partition by episode")
        parsed_features = tuple(
            ResearchFeatureVintage(
                instrument_id=str(row["instrument_id"]),
                horizon=str(row["horizon"]),
                episode_id=str(row["episode_id"]),
                name=str(row["feature_name"]),
                domain=str(row["domain"]),
                value=None if row["feature_value"] is None else float(row["feature_value"]),
                observed_at=_ts(row["observed_at"]),
                available_at=_ts(row["available_at"]),
                lineage_reference=str(row["lineage_reference"]),
                calculation_version=str(row["calculation_version"]),
                quality_index=float(row["quality_index"]),
            )
            for row in features
        )
        parsed_regimes = tuple(
            ResearchRegimeVintage(
                instrument_id=str(row["instrument_id"]),
                horizon=str(row["horizon"]),
                episode_id=str(row["episode_id"]),
                primary_regime=str(row["primary_regime"]),
                observed_at=_ts(row["observed_at"]),
                available_at=_ts(row["available_at"]),
                model_version=str(row["model_version"]),
                feature_snapshot_reference=str(row["feature_snapshot_reference"]),
            )
            for row in regimes
        )
        return ResearchVintages(parsed_features, parsed_regimes)


_JOURNAL = """
select capture_id, payload_sha256, instrument_id, horizon, episode_id,
       event_observed_at, available_at, payload_json
from research_belief_capture_journal
where instrument_id = {instrument:String}
  and horizon = {horizon:String}
  and available_at >= parseDateTime64BestEffort({start:String},3,'UTC')
  and available_at <= parseDateTime64BestEffort({cutoff:String},3,'UTC')
order by available_at, capture_id
limit {limit:UInt64}
format JSONEachRow
"""


async def fetch_atomic_capture_window(
    reader: BeliefVintageReader,
    *,
    instrument_id: str, horizon: str, start: datetime, cutoff: datetime,
    maximum_rows: int = 100_000,
) -> ResearchVintages:
    """Read immutable, checked atomic captures without legacy-history fallback."""
    if not reader.endpoint.startswith(("https://", "http://")):
        raise ValueError("research ClickHouse endpoint required")
    if not reader.database or not reader.database.replace("_", "").isalnum():
        raise ValueError("invalid research database")
    if not instrument_id.strip() or not horizon.strip():
        raise ValueError("exact instrument and horizon required")
    if maximum_rows < 1 or maximum_rows > 100_000:
        raise ValueError("maximum_rows must be 1..100000")
    for stamp in (start, cutoff):
        if stamp.tzinfo is None or stamp.utcoffset() is None:
            raise ValueError("window timestamps must be timezone-aware")
    if start >= cutoff:
        raise ValueError("window start must precede cutoff")
    params = {
        "database": reader.database,
        "param_instrument": instrument_id,
        "param_horizon": horizon,
        "param_start": start.astimezone(timezone.utc).isoformat(),
        "param_cutoff": cutoff.astimezone(timezone.utc).isoformat(),
        "param_limit": str(maximum_rows + 1),
    }
    async with httpx.AsyncClient(auth=(reader.username, reader.password), timeout=20.0) as client:
        rows = await _query(client, reader.endpoint, params, _JOURNAL)
    if len(rows) > maximum_rows:
        raise ValueError("research capture journal query was truncated")
    verified = verified_captures(rows, as_of=cutoff)
    features: list[ResearchFeatureVintage] = []
    regimes: list[ResearchRegimeVintage] = []
    for data in verified:
        if data["instrument_id"] != instrument_id or data["horizon"] != horizon:
            raise ValueError("ClickHouse returned capture outside authorized scope")
        label_at = _ts(data["label_observed_at"])
        if label_at < start or label_at > cutoff:
            raise ValueError("capture label fell outside frozen research window")
        regimes.append(ResearchRegimeVintage(
            instrument_id=instrument_id, horizon=horizon,
            episode_id=data["episode_id"], primary_regime=data["regime"],
            observed_at=label_at, available_at=_ts(data["label_available_at"]),
            model_version=data["regime_model_version"],
            feature_snapshot_reference=data["source_feature_reference"],
        ))
        for value in data["features"]:
            features.append(ResearchFeatureVintage(
                instrument_id=instrument_id, horizon=horizon, episode_id=data["episode_id"],
                name=value["name"], domain=value["domain"], value=value["value"],
                observed_at=_ts(value["observed_at"]),
                available_at=_ts(value["available_at"]),
                lineage_reference=json.dumps(value["lineage_references"], sort_keys=True),
                calculation_version=value["calculation_version"],
                quality_index=float(value["quality_index"]),
            ))
    return ResearchVintages(
        features=tuple(features), regimes=tuple(regimes),
        source="ATOMIC_RESEARCH_CAPTURE_JOURNAL",
    )


async def _query(
    client: httpx.AsyncClient, endpoint: str, params: dict[str, str], query: str
) -> list[dict]:
    response = await client.post(endpoint, params={**params, "query": query})
    response.raise_for_status()
    output = []
    for line in response.text.splitlines():
        if line.strip():
            parsed = json.loads(line)
            if not isinstance(parsed, dict):
                raise ValueError("research SQL returned invalid JSONEachRow")
            output.append(parsed)
    return output


def _ts(value: object) -> datetime:
    result = datetime.fromisoformat(str(value).replace(" ", "T").replace("Z", "+00:00"))
    return result.replace(tzinfo=timezone.utc) if result.tzinfo is None else result.astimezone(timezone.utc)
