"""Internal ADV-003B2 adapter; trusted server index and object store only."""
from decimal import Decimal, InvalidOperation
from . import blind_spot

VERSION = "blind-spot-replay-v1"
CORE = ("version", "mode", "decision", "context", "evidence", "facts",
        "timeframe_alignment", "hypothesis", "market_regime")
TARGETS = (100, 1000, 10000)


def _unavailable(reason):
    return {"version": VERSION, "state": reason, "report": None,
            "decision": "WAIT", "grants_execution_authority": False}


def _depth(context, report, side, target):
    if side is None:
        return {"state": "NOT_REQUESTED"}
    admitted = next(r for r in report["findings"] if r["check"] == "LIQUIDITY")
    if admitted["state"] != "CONTEXT_ONLY":
        return {"state": "UNAVAILABLE"}
    try:
        receipt = context["facts"]["depth"]
        walk = receipt["liquidity"]
        if (walk["version"] != "liquidity-walk-v1" or walk["scope"] != receipt["scope"]
                or walk["evidence_id"] != receipt["evidence_id"]
                or admitted["evidence_ids"] != [walk["evidence_id"]]
                or walk["snapshot_only"] is not True or walk["fees_included"] is not False
                or walk["grants_execution_authority"] is not False
                or walk["used_for_hypothesis"] is not False or walk["decision"] != "WAIT"
                or not isinstance(walk["rows"], list) or len(walk["rows"]) != 6):
            raise ValueError("invalid walk contract")
        matches = [r for r in walk["rows"] if r["side"] == side and r["target_quote_usdt"] == target]
        if len(matches) != 1:
            raise ValueError("ambiguous walk row")
        row = matches[0]
        filled = Decimal(row["observed_quote_usdt"])
        complete = row["complete"]
        if (not filled.is_finite() or not 0 <= filled <= target or type(complete) is not bool
                or complete != (filled == target)):
            raise ValueError("invalid depth amount")
        deviation = None
        if complete:
            value = Decimal(row["mid_deviation_bps"])
            price = Decimal(row["average_price"])
            if not value.is_finite() or value < 0 or not price.is_finite() or price <= 0:
                raise ValueError("invalid depth metrics")
            deviation = str(value)
        elif row["average_price"] is not None or row["mid_deviation_bps"] is not None:
            raise ValueError("partial depth cannot estimate full size")
        return {"state": "SNAPSHOT_COMPLETE" if complete else "SNAPSHOT_INSUFFICIENT_DEPTH",
                "side": side, "target_quote_usdt": target, "observed_quote_usdt": str(filled),
                "mid_deviation_bps": deviation, "evidence_id": walk["evidence_id"],
                "realized_slippage_bps": None, "fees_included": False,
                "limitation": "Single spot snapshot; no guarantee of future fills or realized costs."}
    except (KeyError, TypeError, ValueError, InvalidOperation, ArithmeticError):
        return {"state": "UNAVAILABLE"}


def review_indexed(row, symbol, as_of_ms, objects, *, side=None, target_quote_usdt=None):
    """Replay trusted index; never accept caller-supplied market briefs or context.

    The server must resolve row and objects under its existing authorization.
    No public route, personal portfolio, writes or provider calls are added here.
    """
    from . import contextual_agent, microstructure_context
    if (symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") or type(as_of_ms) is not int
            or not 10**12 <= as_of_ms <= 4102444800000):
        raise ValueError("invalid replay scope")
    if not ((side is None and target_quote_usdt is None) or
            (side in ("BUY", "SELL") and type(target_quote_usdt) is int and target_quote_usdt in TARGETS)):
        raise ValueError("unsupported depth scenario")
    if row is None:
        return _unavailable("NO_INDEXED_OBSERVATION")
    try:
        observation = contextual_agent.verify_observation(row, symbol, as_of_ms, objects)
        if not observation or observation["fresh"] is not True:
            return _unavailable("NO_FRESH_VERIFIED_OBSERVATION")
        b = observation["brief"]
        core = {k: b[k] for k in CORE}
        if not core["evidence"]["ingestion_time_ms"] <= observation["available_ms"] <= as_of_ms:
            raise ValueError("publication cutoff mismatch")
        # Ignore stored supplemental contexts, even when the base replay succeeds.
        try:
            context = microstructure_context.configured(symbol, as_of_ms, objects=objects)
        except (ValueError, KeyError, TypeError, ArithmeticError, OSError):
            context = {}
        if isinstance(context, dict) and context.get("as_of_ms") == as_of_ms:
            core["microstructure_context"] = context
        else:
            context = {}
        report = blind_spot.analyze(core, as_of_ms)
        depth = _depth(context, report, side, target_quote_usdt)
        return {"version": VERSION, "state": "REPLAY_REVIEWED", "report": report,
                "market_replay": {"artifact_id": observation["artifact_id"],
                                  "available_ms": observation["available_ms"]},
                "depth_scenario": depth, "risk_firewall_status": "NOT_EVALUATED",
                "historical_failure": "NOT_ASSESSED", "decision": "WAIT",
                "grants_execution_authority": False}
    except (ValueError, KeyError, TypeError, ArithmeticError, OSError):
        return _unavailable("VERIFICATION_UNAVAILABLE")
