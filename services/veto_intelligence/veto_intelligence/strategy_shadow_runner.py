from __future__ import annotations

import asyncio
import math
from datetime import datetime, timedelta, timezone
from statistics import mean, median, pstdev
from typing import Any

import asyncpg

from .bot_autonomy_runner import strategy_regime
from .strategy_lab import DEFAULT_STRATEGIES
from .strategy_shadow import generate_strategy_shadow_signal


STRATEGY_VALIDATION_VERSION = "strategy-validation-v1"
SHADOW_HORIZONS_SECONDS = (900, 3600)


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _unit(value: Any) -> float | None:
    number = _number(value)
    if number is None:
        return None
    if 0.0 <= number <= 1.0:
        return number
    if 0.0 <= number <= 100.0:
        return number / 100.0
    return None


def _event_risk(external: Any) -> float | None:
    if not isinstance(external, dict):
        return None
    values = []
    for key in ("scheduled_event_risk", "geopolitical_event_risk", "event_risk"):
        value = _unit(external.get(key))
        if value is not None:
            values.append(value)
    return max(values) if values else None


def wilson_lower(successes: int, n: int, z: float = 1.959963984540054) -> float | None:
    if n <= 0:
        return None
    p = successes / n
    z2 = z * z
    denominator = 1.0 + z2 / n
    centre = p + z2 / (2.0 * n)
    margin = z * math.sqrt((p * (1.0 - p) + z2 / (4.0 * n)) / n)
    return max(0.0, (centre - margin) / denominator)


def qualify_prospective_strategy(edges: list[float], hits: list[bool]) -> dict[str, Any]:
    n = min(len(edges), len(hits))
    if n <= 0:
        return {
            "sample_status": "INSUFFICIENT",
            "prospective_samples": 0,
            "mean_edge_bps": None,
            "median_edge_bps": None,
            "edge_std_bps": None,
            "edge_t_stat": None,
            "hit_rate": None,
            "wilson_hit_lower": None,
            "recent_mean_edge_bps": None,
            "prior_mean_edge_bps": None,
            "retention_ratio": None,
            "qualification_reasons": ("no prospective outcomes",),
        }
    values = [float(value) for value in edges[:n]]
    outcomes = [bool(value) for value in hits[:n]]
    avg = mean(values)
    med = median(values)
    sigma = pstdev(values) if n > 1 else 0.0
    t_stat = avg / (sigma / math.sqrt(n)) if sigma > 1e-12 and n > 1 else (99.0 if avg > 0 else 0.0)
    hit_rate = sum(outcomes) / n
    lower = wilson_lower(sum(outcomes), n)

    recent_count = min(40, max(10, n // 3))
    recent = mean(values[-recent_count:]) if n >= recent_count else avg
    prior_values = values[:-recent_count] if n > recent_count else []
    prior = mean(prior_values) if prior_values else None
    retention = None
    if prior is not None and prior > 1e-9:
        retention = recent / prior

    reasons: list[str] = []
    status = "INSUFFICIENT"
    if n >= 30:
        status = "OBSERVED"
    if n >= 60 and prior is not None and prior > 0 and (recent <= 0 or (retention is not None and retention < 0.35)):
        status = "DECAYED"
        reasons.append("recent prospective edge materially decayed versus prior shadow outcomes")
    elif n >= 120:
        gates = {
            "mean prospective edge >= 3 bps": avg >= 3.0,
            "median prospective edge > 0": med > 0.0,
            "edge t-stat >= 1.5": t_stat >= 1.5,
            "hit rate >= 53%": hit_rate >= 0.53,
            "Wilson lower hit bound >= 48%": (lower or 0.0) >= 0.48,
        }
        failed = [name for name, passed in gates.items() if not passed]
        if not failed:
            status = "QUALIFIED"
            reasons.append("all prospective qualification gates passed")
        else:
            status = "OBSERVED"
            reasons.extend(f"qualification gate failed: {name}" for name in failed)
    elif n < 30:
        reasons.append("fewer than 30 prospective outcomes")
    else:
        reasons.append("prospective sample is observable but below 120-outcome qualification floor")

    return {
        "sample_status": status,
        "prospective_samples": n,
        "mean_edge_bps": round(avg, 4),
        "median_edge_bps": round(med, 4),
        "edge_std_bps": round(sigma, 4),
        "edge_t_stat": round(t_stat, 4),
        "hit_rate": round(hit_rate, 6),
        "wilson_hit_lower": None if lower is None else round(lower, 6),
        "recent_mean_edge_bps": round(recent, 4),
        "prior_mean_edge_bps": None if prior is None else round(prior, 4),
        "retention_ratio": None if retention is None else round(retention, 6),
        "qualification_reasons": tuple(reasons),
    }


async def emit_strategy_shadow_signals(pool: asyncpg.Pool, symbols: tuple[str, ...]) -> int:
    written = 0
    async with pool.acquire() as conn:
        for symbol in symbols:
            feature = await conn.fetchrow(
                """select event_ts,mid_price,return_bps,order_flow_imbalance,microprice_edge_bps,
                          liquidation_pressure_z,funding_z,oi_shock_z,volatility_shock_z,
                          liquidity_vacuum_z,venue_dislocation_bps,market_integrity_score,features
                   from veto.feature_snapshots
                   where upper(symbol)=upper($1)
                   order by event_ts desc limit 1""",
                symbol,
            )
            if feature is None or (_number(feature["mid_price"]) or 0.0) <= 0:
                continue
            regime_row = await conn.fetchrow(
                """select primary_regime,confidence,observed_at
                   from veto.regime_snapshots
                   where upper(coalesce(instrument_id,''))=upper($1)
                      or instrument_id in (
                        select canonical_id from veto.instruments
                        where upper(canonical_asset)=upper($1)
                      )
                   order by observed_at desc limit 1""",
                symbol,
            )
            if regime_row is None:
                continue
            admission = await conn.fetchrow(
                """select external_context from public.veto_trade_admission_latest
                   where upper(symbol)=upper($1) order by event_ts desc limit 1""",
                symbol,
            )
            event_risk = _event_risk(admission["external_context"] if admission else None)
            raw_features = dict(feature)
            extra = raw_features.pop("features", None) or {}
            if isinstance(extra, dict):
                for key, value in extra.items():
                    raw_features.setdefault(str(key), value)
            regime = strategy_regime(str(regime_row["primary_regime"] or "UNKNOWN"))
            quality = _number(feature["market_integrity_score"]) or 0.0
            for spec in DEFAULT_STRATEGIES:
                signal = generate_strategy_shadow_signal(
                    spec,
                    regime=regime,
                    features=raw_features,
                    data_quality=quality,
                    event_risk=event_risk,
                )
                result = await conn.execute(
                    """insert into veto.strategy_shadow_signals(
                         strategy_id,strategy_family,symbol,feature_event_ts,regime,signal,
                         score,confidence,reference_price,evidence,methodology_version)
                       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,'strategy-shadow-v1')
                       on conflict(strategy_id,symbol,feature_event_ts,methodology_version) do nothing""",
                    signal.strategy_id,
                    signal.family.value,
                    symbol,
                    feature["event_ts"],
                    regime,
                    signal.signal,
                    signal.score,
                    signal.confidence,
                    float(feature["mid_price"]),
                    __import__("json").dumps({"features": signal.evidence, "reasons": list(signal.reasons), "prospective_only": True}),
                )
                written += int(result.endswith("1"))
    return written


async def resolve_strategy_shadow_outcomes(
    pool: asyncpg.Pool,
    *,
    horizons: tuple[int, ...] = SHADOW_HORIZONS_SECONDS,
    limit: int = 20,
) -> int:
    """Resolve matured prospective signals in one bounded statement per horizon.

    The previous implementation performed one future-price lookup and one insert for
    every signal. The bounded set-based path keeps the same
    prospective semantics while using the `(symbol,event_ts)` market-history index and
    at most one database round trip per horizon.
    """
    written = 0
    async with pool.acquire() as conn:
        for horizon in horizons:
            inserted = await conn.fetchval(
                """with due as (
                     select s.shadow_signal_id,s.symbol,s.signal,s.feature_event_ts,s.reference_price
                       from veto.strategy_shadow_signals s
                      where s.signal in ('LONG','SHORT')
                        and not exists (
                          select 1
                            from veto.strategy_shadow_outcomes o
                           where o.shadow_signal_id=s.shadow_signal_id
                             and o.horizon_seconds=$1::int
                        )
                        and s.reference_price is not null
                        and s.reference_price > 0
                        -- Retention can make very old prospective signals impossible
                        -- to resolve. Skip any signal that predates the oldest retained
                        -- feature observation instead of rescanning it forever.
                        and s.feature_event_ts >= (
                          select min(history_floor.event_ts)
                            from veto.feature_snapshots history_floor
                        )
                        and s.feature_event_ts <= now()-($1::int * interval '1 second')
                      order by s.feature_event_ts desc
                      limit $2::int
                   ), matched as (
                     select d.shadow_signal_id,d.signal,d.reference_price,
                            f.event_ts as future_event_ts,f.mid_price as future_price
                       from due d
                       cross join lateral (
                         select fs.event_ts,fs.mid_price
                           from veto.feature_snapshots fs
                          where fs.symbol=d.symbol
                            and fs.mid_price is not null
                            and fs.mid_price > 0
                            and fs.event_ts >= d.feature_event_ts+($1::int * interval '1 second')
                            and fs.event_ts <= d.feature_event_ts+($1::int * interval '1 second')+interval '10 minutes'
                          order by fs.event_ts asc
                          limit 1
                       ) f
                   ), inserted as (
                     insert into veto.strategy_shadow_outcomes(
                       shadow_signal_id,horizon_seconds,observed_at,future_price,
                       directional_edge_bps,direction_correct,methodology_version
                     )
                     select shadow_signal_id,$1::int,future_event_ts,future_price,
                            case when signal='LONG'
                              then (future_price/reference_price-1.0)*10000.0
                              else -(future_price/reference_price-1.0)*10000.0
                            end as directional_edge_bps,
                            case when signal='LONG'
                              then (future_price/reference_price-1.0)>0
                              else (future_price/reference_price-1.0)<0
                            end as direction_correct,
                            'strategy-shadow-outcome-v1'
                       from matched
                     on conflict(shadow_signal_id,horizon_seconds) do nothing
                     returning 1
                   )
                   select count(*)::int from inserted""",
                horizon,
                limit,
            )
            written += int(inserted or 0)
    return written


async def recompute_strategy_validation(pool: asyncpg.Pool) -> int:
    written = 0
    async with pool.acquire() as conn:
        groups = await conn.fetch(
            """select s.strategy_id,s.symbol,o.horizon_seconds,
                      array_agg(o.directional_edge_bps::float order by s.feature_event_ts) edges,
                      array_agg(o.direction_correct order by s.feature_event_ts) hits
               from veto.strategy_shadow_signals s
               join veto.strategy_shadow_outcomes o on o.shadow_signal_id=s.shadow_signal_id
               group by s.strategy_id,s.symbol,o.horizon_seconds"""
        )
        for row in groups:
            summary = qualify_prospective_strategy(list(row["edges"] or []), list(row["hits"] or []))
            result = await conn.execute(
                """insert into veto.strategy_validation_summaries(
                     strategy_id,symbol,horizon_seconds,computed_at,prospective_samples,
                     mean_edge_bps,median_edge_bps,edge_std_bps,edge_t_stat,hit_rate,
                     wilson_hit_lower,recent_mean_edge_bps,prior_mean_edge_bps,retention_ratio,
                     sample_status,qualification_reasons,methodology_version)
                   values($1,$2,$3,now(),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'strategy-validation-v1')
                   on conflict(strategy_id,symbol,horizon_seconds) do update set
                     computed_at=excluded.computed_at,
                     prospective_samples=excluded.prospective_samples,
                     mean_edge_bps=excluded.mean_edge_bps,
                     median_edge_bps=excluded.median_edge_bps,
                     edge_std_bps=excluded.edge_std_bps,
                     edge_t_stat=excluded.edge_t_stat,
                     hit_rate=excluded.hit_rate,
                     wilson_hit_lower=excluded.wilson_hit_lower,
                     recent_mean_edge_bps=excluded.recent_mean_edge_bps,
                     prior_mean_edge_bps=excluded.prior_mean_edge_bps,
                     retention_ratio=excluded.retention_ratio,
                     sample_status=excluded.sample_status,
                     qualification_reasons=excluded.qualification_reasons,
                     methodology_version=excluded.methodology_version""",
                row["strategy_id"], row["symbol"], row["horizon_seconds"],
                summary["prospective_samples"], summary["mean_edge_bps"], summary["median_edge_bps"],
                summary["edge_std_bps"], summary["edge_t_stat"], summary["hit_rate"],
                summary["wilson_hit_lower"], summary["recent_mean_edge_bps"], summary["prior_mean_edge_bps"],
                summary["retention_ratio"], summary["sample_status"], list(summary["qualification_reasons"]),
            )
            written += int(result.endswith("1") or result.endswith("UPDATE 1"))
    return written


async def load_strategy_sample_statuses(conn: asyncpg.Connection, symbol: str) -> dict[str, str]:
    rows = await conn.fetch(
        """select strategy_id,horizon_seconds,sample_status
           from veto.strategy_validation_summaries
           where upper(symbol)=upper($1)""",
        symbol,
    )
    by_strategy: dict[str, dict[int, str]] = {}
    for row in rows:
        by_strategy.setdefault(str(row["strategy_id"]), {})[int(row["horizon_seconds"])] = str(row["sample_status"])
    result: dict[str, str] = {}
    for spec in DEFAULT_STRATEGIES:
        statuses = by_strategy.get(spec.strategy_id, {})
        values = [statuses.get(horizon, "INSUFFICIENT") for horizon in SHADOW_HORIZONS_SECONDS]
        if "DECAYED" in values:
            result[spec.strategy_id] = "DECAYED"
        elif all(value == "QUALIFIED" for value in values):
            result[spec.strategy_id] = "QUALIFIED"
        elif any(value in {"OBSERVED", "QUALIFIED"} for value in values):
            result[spec.strategy_id] = "OBSERVED"
        else:
            result[spec.strategy_id] = "INSUFFICIENT"
    return result


async def strategy_lab_loop(
    pool: asyncpg.Pool,
    symbols: tuple[str, ...],
    *,
    interval_seconds: int = 60,
    validation_interval_seconds: int = 3600,
) -> None:
    validation_counter = 0
    validation_every = max(1, math.ceil(validation_interval_seconds / interval_seconds))
    while True:
        phase = "emit"
        try:
            await emit_strategy_shadow_signals(pool, symbols)
            phase = "resolve"
            await resolve_strategy_shadow_outcomes(pool)
            validation_counter += 1
            if validation_counter >= validation_every:
                phase = "validate"
                await recompute_strategy_validation(pool)
                validation_counter = 0
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(
                "strategy-lab shadow error: "
                f"phase={phase} type={type(exc).__name__} detail={exc}"
            )
        await asyncio.sleep(interval_seconds)
