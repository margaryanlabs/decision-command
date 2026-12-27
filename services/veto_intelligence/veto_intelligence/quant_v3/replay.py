"""A single journal read for ATLAS, the chart and research-only shadow stances."""

from dataclasses import asdict
from datetime import UTC, datetime
from statistics import pstdev

from ..features import book_metrics, zscore
from ..models import BookTop
from ..strategy_lab import DEFAULT_STRATEGIES, StrategyFamily, normalize_strategy_regime
from ..strategy_shadow import generate_strategy_shadow_signal
from .chart import ChartRequest, project_chart
from .exchange import INTERVAL_MS, Event, ExchangeAdapter
from .history import History, require_internal


def _funding_z(events: list[Event], latest: dict):
    """Temporal z-score of observed rates, never a settlement or a carry return."""
    if latest["status"] != "LIVE":
        return None
    minute = latest["event_ms"] // 60000
    interval = latest["values"]["interval_h"]
    slots = {}
    for e in sorted(events, key=lambda e: e.event_ms):
        if e.kind == "funding" and e.values["interval_h"] == interval:
            slots[e.event_ms // 60000] = e.values["rate"]
    if not all(m in slots for m in range(minute - 10, minute)):
        return None
    prior = [slots[m] for m in range(minute - 10, minute)]
    if pstdev(prior) < 1e-9:
        return None
    return zscore(latest["values"]["rate"], prior)


def shadow_stances(packet, market, context):
    """Evaluate only families supported by these inputs. No trade flow is inferred from quotes."""
    channels = market["channels"]
    regime = normalize_strategy_regime(packet.regime.primary if packet.regime else None)
    features = {}
    if packet.regime and packet.status == "LIVE":
        current, previous = packet.candles[-1], packet.candles[-2]
        features["return_bps"] = (current.close / previous.close - 1) * 10000
        book = channels["book"]
        if book["status"] == "LIVE":
            values = book["values"]
            top = BookTop(
                market["venue"],
                market["instrument"],
                datetime.fromtimestamp(book["event_ms"] / 1000, UTC),
                [(values["bid"], values["bid_base"])],
                [(values["ask"], values["ask_base"])],
            )
            features["microprice_edge_bps"] = book_metrics(top)["microprice_edge_bps"]
        features["funding_z"] = _funding_z(context, channels["funding"])
    results = []
    requirements = {
        StrategyFamily.MEAN_REVERSION: ("return_bps", "microprice_edge_bps"),
        StrategyFamily.FUNDING_BASIS: ("funding_z",),
    }
    for spec in DEFAULT_STRATEGIES:
        if spec.family not in requirements:
            continue
        keys = requirements[spec.family]
        missing = [k for k in keys if features.get(k) is None]
        if missing:
            results.append(
                {"strategy_id": spec.strategy_id, "status": "UNAVAILABLE", "signal": None, "missing": missing}
            )
            continue
        # This local score measures only required-input completeness for shadow evaluation.
        completeness = 100 * sum(features.get(k) is not None for k in keys) / len(keys)
        result = generate_strategy_shadow_signal(
            spec, regime=regime, features=features, data_quality=completeness
        )
        results.append({"status": "SHADOW", **asdict(result)})
    return results


async def replay(store: History, adapter: ExchangeAdapter, as_of_ms: int, bars: int):
    require_internal()
    events = await store.read(adapter, as_of_ms, bars=bars)
    if any(e.received_ms > as_of_ms for e in events):
        raise ValueError("future journal receipt")
    request = ChartRequest(
        asset=adapter.asset,
        venue=adapter.venue,
        timeframe=adapter.timeframe,
        as_of_ms=as_of_ms,
        candles=[e.model_dump() for e in events if e.kind == "candle"],
    )
    context = [e for e in events if e.kind != "candle"]
    packet, market = project_chart(request, context_events=context)
    interval = INTERVAL_MS[adapter.timeframe]
    latest = as_of_ms // interval * interval
    actual = {bar.event_ms for bar in events if bar.kind == "candle"}
    expected = range(max(interval, latest - (bars - 1) * interval), latest + 1, interval)
    missing = [t for t in expected if t not in actual]
    return {
        "chart": packet,
        "atlas": market,
        "coverage": {
            "expected": len(expected),
            "observed": len(actual),
            "missing_count": len(missing),
            "first_missing_end_ms": missing[0] if missing else None,
        },
        "strategies": shadow_stances(packet, market, context),
        "execution_authorized": False,
    }
