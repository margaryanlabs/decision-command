from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import asyncpg
import httpx


RECONCILIATION_INTERVAL_SECONDS = 900
CLICKHOUSE_TABLES = (
    "raw_trades",
    "raw_orderbooks",
    "raw_liquidations",
    "feature_snapshots",
    "raw_observations",
    "normalized_observations",
    "versioned_feature_values",
    "regime_history",
    "capital_regime_history",
)


def _utc(value: str | datetime | None) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        result = value
    else:
        result = datetime.fromisoformat(str(value).replace(" ", "T").replace("Z", "+00:00"))
    return result.replace(tzinfo=timezone.utc) if result.tzinfo is None else result.astimezone(timezone.utc)


def _status(last_event_at: datetime | None, physical_rows: int, *, stale_seconds: int) -> str:
    if physical_rows <= 0:
        return "EMPTY"
    if last_event_at is None:
        return "UNVERIFIED"
    age = (datetime.now(timezone.utc) - last_event_at).total_seconds()
    return "LIVE" if age <= stale_seconds else "STALE"


@dataclass(slots=True, frozen=True)
class ReconciliationRow:
    component: str
    provider: str | None
    venue: str | None
    symbol: str | None
    feed: str
    physical_rows: int
    first_event_at: datetime | None
    last_event_at: datetime | None
    status: str
    detail: dict[str, Any]


CRITICAL_LIVE_FEEDS = frozenset({
    "raw_trades",
    "raw_orderbooks",
    "feature_snapshots",
})

# Only provider-native streams expected to produce observations continuously are
# eligible for minute-coverage diagnostics. Sparse feeds such as funding must not
# be mislabeled as broken merely because they update on a slower market cadence.
CONTINUOUS_OBSERVATION_TYPES = frozenset({
    "order_book_update",
    "trade",
    "derivatives_ticker",
    "mark_price",
})
RECENT_QUALITY_WINDOW_MINUTES = 60

# Runtime counters are scoped to the ingestion feeds, whereas ClickHouse table
# names are storage-oriented. This mapping is explicit to avoid pretending that
# historical physical rows and process-lifetime counters share one denominator.
COUNTER_FEED_BY_RECONCILIATION_FEED = {
    "raw_trades": ("bybit", "trades"),
    "raw_orderbooks": ("bybit", "orderbook"),
    "raw_liquidations": ("bybit", "liquidations"),
    "feature_snapshots": ("veto", "features"),
}


def recent_raw_quality_detail(
    row: dict[str, Any],
    *,
    feed: str,
) -> dict[str, Any]:
    recent_rows = max(0, int(row.get("recent_rows") or 0))
    unique_fingerprints = max(0, int(row.get("unique_fingerprints") or 0))
    duplicate_events = max(0, recent_rows - min(recent_rows, unique_fingerprints))
    malformed_events = max(0, int(row.get("malformed_events") or 0))
    future_timestamp_events = max(0, int(row.get("future_timestamp_events") or 0))
    clock_inversion_events = max(0, int(row.get("clock_inversion_events") or 0))
    observed_minutes = max(0, int(row.get("observed_minutes") or 0))
    first_at = _utc(row.get("first_event_at"))
    last_at = _utc(row.get("last_event_at"))

    expected_minutes: int | None = None
    continuity_ratio: float | None = None
    if (
        feed in CONTINUOUS_OBSERVATION_TYPES
        and recent_rows > 0
        and first_at is not None
        and last_at is not None
    ):
        span_seconds = max(0.0, (last_at - first_at).total_seconds())
        expected_minutes = min(
            RECENT_QUALITY_WINDOW_MINUTES,
            max(1, int(span_seconds // 60) + 1),
        )
        continuity_ratio = min(1.0, observed_minutes / expected_minutes)

    return {
        "quality_window_minutes": RECENT_QUALITY_WINDOW_MINUTES,
        "recent_rows": recent_rows,
        "unique_fingerprints_estimate": unique_fingerprints,
        "duplicate_events_estimate": duplicate_events,
        "duplicate_rate_estimate": (
            round(duplicate_events / recent_rows, 8) if recent_rows else None
        ),
        "malformed_events": malformed_events,
        "future_timestamp_events": future_timestamp_events,
        "clock_inversion_events": clock_inversion_events,
        "observed_minutes": observed_minutes if feed in CONTINUOUS_OBSERVATION_TYPES else None,
        "expected_minutes": expected_minutes,
        "continuity_ratio": (
            None if continuity_ratio is None else round(continuity_ratio, 6)
        ),
        "quality_semantics": (
            "Recent provider-native persisted rows; duplicate count is estimated "
            "from uniqCombined64(fingerprint), not a lifetime exact count."
        ),
    }


def clickhouse_catalog_state(rows: list[ReconciliationRow]) -> tuple[str, str]:
    """Summarize only continuous critical feeds for the catalog status.

    Historical parts prove that ClickHouse was used; they do not prove that the
    active ingestion plane is healthy.  The catalog therefore remains LIVE only
    when the continuously produced raw trades/orderbooks and derived feature
    snapshots are fresh in the measured reconciliation snapshot.
    """
    critical = [
        row
        for row in rows
        if row.component == f"clickhouse:{row.feed}"
        and row.feed in CRITICAL_LIVE_FEEDS
    ]
    statuses = {row.feed: row.status for row in critical}
    total_rows = sum(row.physical_rows for row in critical)
    if critical and all(statuses.get(feed) == "LIVE" for feed in CRITICAL_LIVE_FEEDS):
        state = "LIVE"
    elif total_rows > 0:
        state = "DEGRADED"
    else:
        state = "UNOBSERVED"
    detail = ",".join(
        f"{feed}={statuses.get(feed, 'UNOBSERVED')}"
        for feed in sorted(CRITICAL_LIVE_FEEDS)
    )
    return state, detail


class ClickHouseDataAssetReconciler:
    """Measure physical ClickHouse persistence without mutating the data plane."""

    def __init__(
        self,
        endpoint: str,
        database: str,
        username: str,
        password: str,
    ) -> None:
        self.endpoint = endpoint.rstrip("/")
        self.database = database
        self.auth = (username, password)

    async def _query(self, query: str) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(auth=self.auth, timeout=120.0) as client:
            response = await client.post(
                self.endpoint,
                params={"database": self.database, "query": query},
            )
            response.raise_for_status()
        return [
            json.loads(line)
            for line in response.text.splitlines()
            if line.strip()
        ]

    async def snapshot(self) -> list[ReconciliationRow]:
        part_rows = await self._query(
            """
            select table, sum(rows) as physical_rows
            from system.parts
            where database = currentDatabase()
              and active
              and table in (
                'raw_trades','raw_orderbooks','raw_liquidations','feature_snapshots',
                'raw_observations','normalized_observations','versioned_feature_values',
                'regime_history','capital_regime_history'
              )
            group by table
            order by table
            format JSONEachRow
            """
        )
        counts = {str(row["table"]): int(row["physical_rows"]) for row in part_rows}

        bounds = await self._query(
            """
            select 'raw_trades' as table_name,
                   min(event_ts) as first_event_at,max(event_ts) as last_event_at
              from raw_trades
            union all
            select 'raw_orderbooks',min(event_ts),max(event_ts) from raw_orderbooks
            union all
            select 'raw_liquidations',min(event_ts),max(event_ts) from raw_liquidations
            union all
            select 'feature_snapshots',min(event_ts),max(event_ts) from feature_snapshots
            union all
            select 'raw_observations',min(provider_ts),max(provider_ts) from raw_observations
            union all
            select 'normalized_observations',min(provider_ts),max(provider_ts) from normalized_observations
            union all
            select 'versioned_feature_values',min(observed_at),max(observed_at) from versioned_feature_values
            union all
            select 'regime_history',min(observed_at),max(observed_at) from regime_history
            union all
            select 'capital_regime_history',min(observed_at),max(observed_at) from capital_regime_history
            format JSONEachRow
            """
        )
        temporal = {
            str(row["table_name"]): (_utc(row.get("first_event_at")), _utc(row.get("last_event_at")))
            for row in bounds
        }

        rows: list[ReconciliationRow] = []
        for table in CLICKHOUSE_TABLES:
            first_at, last_at = temporal.get(table, (None, None))
            physical = counts.get(table, 0)
            stale_seconds = 120 if table in {
                "raw_trades", "raw_orderbooks", "raw_liquidations", "feature_snapshots"
            } else 900
            rows.append(
                ReconciliationRow(
                    component=f"clickhouse:{table}",
                    provider="veto" if table not in {
                        "raw_trades","raw_orderbooks","raw_liquidations",
                        "raw_observations","normalized_observations"
                    } else None,
                    venue=None,
                    symbol=None,
                    feed=table,
                    physical_rows=physical,
                    first_event_at=first_at,
                    last_event_at=last_at,
                    status=_status(last_at, physical, stale_seconds=stale_seconds),
                    detail={
                        "count_source": "system.parts",
                        "count_semantics": "physical_active_part_rows",
                    },
                )
            )

        provider_rows = await self._query(
            """
            select provider,venue,observation_type,
                   count() as physical_rows,
                   min(provider_ts) as first_event_at,
                   max(provider_ts) as last_event_at
              from raw_observations
             group by provider,venue,observation_type
             order by provider,venue,observation_type
             format JSONEachRow
            """
        )
        # Lifetime exact duplicate scans across 100M+ raw rows would be too
        # expensive for a 15-minute health loop. Profile only a bounded recent
        # window and label the fingerprint cardinality as an estimate.
        recent_quality_rows = await self._query(
            f"""
            select provider,venue,observation_type,
                   count() as recent_rows,
                   uniqCombined64(fingerprint) as unique_fingerprints,
                   countIf(
                     fingerprint='' or instrument_id='' or provider='' or venue=''
                     or observation_type=''
                   ) as malformed_events,
                   countIf(provider_ts > now() + interval 5 minute)
                     as future_timestamp_events,
                   countIf(ingestion_ts + interval 5 minute < provider_ts)
                     as clock_inversion_events,
                   countDistinct(toStartOfMinute(provider_ts)) as observed_minutes,
                   min(provider_ts) as first_event_at,
                   max(provider_ts) as last_event_at
              from raw_observations
             where provider_ts >= now() - interval {RECENT_QUALITY_WINDOW_MINUTES} minute
             group by provider,venue,observation_type
             order by provider,venue,observation_type
             format JSONEachRow
            """
        )
        recent_quality = {
            (
                str(row["provider"]),
                str(row["venue"]),
                str(row["observation_type"]),
            ): row
            for row in recent_quality_rows
        }
        for row in provider_rows:
            provider = str(row["provider"])
            venue = str(row["venue"])
            feed = str(row["observation_type"])
            physical = int(row["physical_rows"])
            first_at = _utc(row.get("first_event_at"))
            last_at = _utc(row.get("last_event_at"))
            quality = recent_quality.get((provider, venue, feed))
            detail: dict[str, Any] = {
                "table": "raw_observations",
                "coverage": "provider-native payload archive",
                "counter_coverage": "UNAVAILABLE",
            }
            if quality is not None:
                detail.update(recent_raw_quality_detail(quality, feed=feed))
            else:
                detail.update({
                    "quality_window_minutes": RECENT_QUALITY_WINDOW_MINUTES,
                    "recent_rows": 0,
                    "duplicate_events_estimate": None,
                    "duplicate_rate_estimate": None,
                    "malformed_events": None,
                    "future_timestamp_events": None,
                    "clock_inversion_events": None,
                    "observed_minutes": None,
                    "expected_minutes": None,
                    "continuity_ratio": None,
                    "quality_semantics": "No provider-native rows observed in the recent quality window.",
                })
            rows.append(
                ReconciliationRow(
                    component=f"clickhouse:raw_observations:{provider}:{venue}:{feed}",
                    provider=provider,
                    venue=venue,
                    symbol=None,
                    feed=feed,
                    physical_rows=physical,
                    first_event_at=first_at,
                    last_event_at=last_at,
                    status=_status(last_at, physical, stale_seconds=300),
                    detail=detail,
                )
            )
        return rows


async def persist_reconciliation(
    pool: asyncpg.Pool,
    rows: list[ReconciliationRow],
    *,
    configured_auxiliary_providers: tuple[str, ...],
) -> None:
    async with pool.acquire() as conn:
        counter_rows = await conn.fetch(
            """select venue,symbol,feed,received_events,persisted_events,rejected_events,
                      first_received_at,last_received_at,last_persisted_at,last_rejected_at
                 from veto.ingestion_runtime_counters"""
        )
        counters = {
            (str(row["venue"]), str(row["symbol"]), str(row["feed"])): row
            for row in counter_rows
        }
        counter_aggregates: dict[tuple[str, str], dict[str, object]] = {}
        for counter in counter_rows:
            key = (str(counter["venue"]), str(counter["feed"]))
            aggregate = counter_aggregates.setdefault(
                key,
                {
                    "received_events": 0,
                    "persisted_events": 0,
                    "rejected_events": 0,
                    "symbol_rows": 0,
                    "first_received_at": None,
                    "last_received_at": None,
                    "last_persisted_at": None,
                    "last_rejected_at": None,
                },
            )
            aggregate["received_events"] = int(aggregate["received_events"]) + int(counter["received_events"])
            aggregate["persisted_events"] = int(aggregate["persisted_events"]) + int(counter["persisted_events"])
            aggregate["rejected_events"] = int(aggregate["rejected_events"]) + int(counter["rejected_events"])
            aggregate["symbol_rows"] = int(aggregate["symbol_rows"]) + 1
            for field, choose in (
                ("first_received_at", min),
                ("last_received_at", max),
                ("last_persisted_at", max),
                ("last_rejected_at", max),
            ):
                value = counter[field]
                current = aggregate[field]
                if value is not None and (current is None or choose(value, current) == value):
                    aggregate[field] = value

        for row in rows:
            counter = None
            counter_scope = "UNAVAILABLE"
            if row.venue and row.symbol:
                counter = counters.get((row.venue, row.symbol, row.feed))
                counter_scope = "venue_symbol_feed" if counter is not None else "UNAVAILABLE"
            elif row.component == f"clickhouse:{row.feed}":
                counter = counter_aggregates.get(COUNTER_FEED_BY_RECONCILIATION_FEED.get(row.feed, ("", "")))
                counter_scope = "venue_feed_aggregate" if counter is not None else "UNAVAILABLE"
            detail = dict(row.detail)
            if counter is None:
                detail["counter_coverage"] = "UNAVAILABLE"
            else:
                counter_values = dict(counter)
                received = int(counter_values["received_events"])
                persisted = int(counter_values["persisted_events"])
                rejected = int(counter_values["rejected_events"])
                # Duplicates are not instrumented yet and remain explicitly
                # unavailable. A zero here would falsely claim losslessness.
                delta = received - persisted - rejected
                detail.update(
                    {
                        "counter_coverage": counter_scope,
                        "counter_symbol_rows": int(counter_values.get("symbol_rows", 1)),
                        "counter_first_received_at": counter_values.get("first_received_at"),
                        "counter_last_received_at": counter_values.get("last_received_at"),
                        "counter_last_persisted_at": counter_values.get("last_persisted_at"),
                        "counter_last_rejected_at": counter_values.get("last_rejected_at"),
                        "duplicate_events": None,
                        "malformed_events": None,
                        "reconciliation_equation": "received = persisted + rejected + duplicates",
                        "reconciliation_delta_without_duplicates": delta,
                    }
                )
            status = "DEGRADED" if counter is not None and int(detail["reconciliation_delta_without_duplicates"]) != 0 else row.status
            await conn.execute(
                """insert into public.veto_data_plane_reconciliation_latest(
                     component,provider,venue,symbol,feed,physical_rows,
                     first_event_at,last_event_at,received_events,persisted_events,
                     rejected_events,status,detail,checked_at
                   ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,now())
                   on conflict(component) do update set
                     provider=excluded.provider,venue=excluded.venue,symbol=excluded.symbol,
                     feed=excluded.feed,physical_rows=excluded.physical_rows,
                     first_event_at=excluded.first_event_at,last_event_at=excluded.last_event_at,
                     received_events=excluded.received_events,persisted_events=excluded.persisted_events,
                     rejected_events=excluded.rejected_events,status=excluded.status,
                     detail=excluded.detail,checked_at=now()""",
                row.component,
                row.provider,
                row.venue,
                row.symbol,
                row.feed,
                row.physical_rows,
                row.first_event_at,
                row.last_event_at,
                None if counter is None else int(counter["received_events"]),
                None if counter is None else int(counter["persisted_events"]),
                None if counter is None else int(counter["rejected_events"]),
                status,
                json.dumps(detail, default=str),
            )

        provider_coverage = {
            row.provider
            for row in rows
            if row.provider
            and row.component.startswith("clickhouse:raw_observations:")
            and row.physical_rows > 0
        }
        clickhouse_rows = sum(
            row.physical_rows
            for row in rows
            if row.component in {
                "clickhouse:raw_trades",
                "clickhouse:raw_orderbooks",
                "clickhouse:raw_liquidations",
                "clickhouse:raw_observations",
                "clickhouse:feature_snapshots",
            }
        )
        expected = set(configured_auxiliary_providers)
        observed = provider_coverage & expected
        if expected and observed == expected:
            aux_state = "LIVE"
        elif observed:
            aux_state = "DEGRADED"
        elif expected:
            aux_state = "UNOBSERVED"
        else:
            aux_state = "DISABLED"

        clickhouse_state, critical_feed_status = clickhouse_catalog_state(rows)
        await conn.execute(
            """update public.veto_data_core_catalog
                  set implementation_state=$2,
                      truth=$3,
                      updated_at=now()
                where component_id=$1""",
            "clickhouse",
            clickhouse_state,
            (
                f"ClickHouse production data plane measured from active physical parts; "
                f"{clickhouse_rows} active rows across raw/feature tables; "
                f"critical freshness: {critical_feed_status}."
                if clickhouse_rows > 0
                else "ClickHouse configured but no physical rows were measured by reconciliation."
            ),
        )
        await conn.execute(
            """update public.veto_data_core_catalog
                  set implementation_state=$2,
                      truth=$3,
                      updated_at=now()
                where component_id=$1""",
            "multi-venue-streams",
            aux_state,
            (
                "Configured auxiliary providers: "
                + (",".join(sorted(expected)) if expected else "none")
                + "; physically observed raw providers: "
                + (",".join(sorted(provider_coverage)) if provider_coverage else "none")
                + "."
            ),
        )

        decision_count = int(await conn.fetchval("select count(*) from veto.decision_records") or 0)
        outcome_count = int(await conn.fetchval("select count(*) from veto.decision_outcomes") or 0)
        await conn.execute(
            """update public.veto_data_core_catalog
                  set implementation_state=$1,
                      truth=$2,
                      updated_at=now()
                where component_id='outcome-core'""",
            "LIVE" if decision_count > 0 else "READY",
            f"Canonical decision graph: {decision_count} decision records and {outcome_count} measured decision outcomes.",
        )
        await conn.execute("select veto.refresh_dataset_flywheel_status()")


async def data_asset_reconciliation_loop(
    pool: asyncpg.Pool,
    *,
    clickhouse_url: str,
    clickhouse_database: str,
    clickhouse_username: str,
    clickhouse_password: str,
    configured_auxiliary_providers: tuple[str, ...],
    interval_seconds: int = RECONCILIATION_INTERVAL_SECONDS,
    startup_delay_seconds: int = 300,
) -> None:
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
    reconciler = ClickHouseDataAssetReconciler(
        clickhouse_url,
        clickhouse_database,
        clickhouse_username,
        clickhouse_password,
    )
    while True:
        try:
            rows = await reconciler.snapshot()
            await persist_reconciliation(
                pool,
                rows,
                configured_auxiliary_providers=configured_auxiliary_providers,
            )
            physical = sum(
                row.physical_rows for row in rows if row.component.count(":") == 1
            )
            providers = sorted(
                {
                    row.provider
                    for row in rows
                    if row.provider
                    and row.component.startswith("clickhouse:raw_observations:")
                }
            )
            print(
                "VETO data-asset reconciliation: "
                f"{physical} physical table rows · raw providers={','.join(providers) or 'none'}"
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"data-asset reconciliation error: {type(exc).__name__}: {exc}")
        await asyncio.sleep(max(60, interval_seconds))
