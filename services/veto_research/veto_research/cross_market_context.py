"""Read-only, independently replay-verified archived series; no provider I/O."""
import os

from . import cross_market as cm


def configured(session, actor, anchor, end, cutoff, *, store_factory=None, peer=None):
    # Existing worker/source approvals, no new flags or migrations.
    series = {}
    if os.getenv("VETO_CONTINUOUS_MARKET_ENABLED") != "true" or os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        return cm.build(anchor,end,cutoff,series)
    from . import contextual_agent as ca
    try:
        symbols = cm.SYMBOLS if peer is None else (anchor, peer)
        with session(actor) as conn:
            rows = {symbol:ca.observation_index(conn,symbol,cutoff,observed_ms=end) for symbol in symbols}
        if store_factory is None:
            from .objects import configured_objects
            store_factory = configured_objects
        if not any(row and row["observed_ms"]==end for row in rows.values()):
            return cm.build(anchor,end,cutoff,series)
        objects=store_factory()
    except Exception:
        return cm.build(anchor,end,cutoff,series)
    for symbol,row in rows.items():
        try:
            if row is None or row["observed_ms"] != end:
                continue
            verified=ca.verify_observation(row,symbol,cutoff,objects,include_closes=True)
            if verified and verified["fresh"]:
                series[symbol]={"observed_ms":row["observed_ms"],"available_ms":row["available_ms"],
                                "evidence_id":row["evidence_id"],"raw_sha256":row["raw_sha256"],
                                "closes":verified["closes"]}
        except Exception:
            # Independent peer failure must not hide other usable observations.
            continue
    context = cm.build(anchor,end,cutoff,series)
    for pair in context["pairs"]:
        pair["raw_sha256"] = {
            "anchor": series[pair["left"]]["raw_sha256"],
            "peer": series[pair["right"]]["raw_sha256"],
        }
    return context
