"""Bounded, explicitly requested public snapshots; no storage or scheduler writes."""
import os

VERSION = "microstructure-context-v1"
SOURCES = {"depth": ("binance_us", "spot", 15000, "VETO_SPOT_DEPTH_SOURCE_APPROVED"),
           "open_interest": ("binance", "usdm_perpetual", 60000, "VETO_USDM_CONTEXT_SOURCE_APPROVED"),
           "funding": ("binance", "usdm_perpetual", 86400000, "VETO_USDM_CONTEXT_SOURCE_APPROVED")}
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")


def allowed(source, symbol):
    return (source in SOURCES and symbol in SYMBOLS
            and os.getenv("VETO_MICROSTRUCTURE_ON_DEMAND_APPROVED") == "true"
            and os.getenv(SOURCES[source][3]) == "true")


def refresh(source, symbol, client, *, capture, project, clock, liquidity=None, previous_delta=None):
    if not allowed(source, symbol):
        raise ValueError("source not approved")
    receipt, raw = capture(client, source, symbol, clock=clock)
    venue, market, ttl, _ = SOURCES[source]
    requested, captured = receipt["requested_ms"], receipt["captured_ms"]
    if (receipt["source"] != source or receipt["scope"] != {"instrument":symbol,"venue":venue,"market":market,"quote":"USDT"}
            or project(source, symbol, raw, requested, captured) != receipt
            or receipt["decision"] != "WAIT" or receipt["grants_execution_authority"] is not False):
        raise ValueError("snapshot mismatch")
    origin = requested if source == "depth" else receipt["provider_time_ms"]
    now = clock()
    if type(origin) is not int or type(now) is not int or not origin <= captured <= now <= origin+ttl:
        raise ValueError("snapshot expired")
    row = {**receipt,"valid_until_ms":origin+ttl,"persisted":False}
    if source == "depth" and liquidity is not None:
        row["liquidity"] = liquidity(raw, receipt)
        now = clock()
        if type(now) is not int or not captured <= now <= origin+ttl:
            raise ValueError("snapshot expired during liquidity analysis")
    if source in ("open_interest", "funding") and previous_delta is not None:
        delta = previous_delta(receipt)
        if delta is not None:
            row["derivatives_delta"] = delta
        now = clock()
        if type(now) is not int or not captured <= now <= origin+ttl:
            raise ValueError("snapshot expired during derivatives comparison")
    return {"version":VERSION,"symbol":symbol,"as_of_ms":now,"status":"PARTIAL",
            "facts":{source:row},"missing":{s:"NOT_REQUESTED" for s in SOURCES if s!=source},
            "decision":"WAIT","grants_execution_authority":False,"used_for_hypothesis":False,
            "snapshot_only":True,"risk_firewall_status":"NOT_EVALUATED","persisted":False}
