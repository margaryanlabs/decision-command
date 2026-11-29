"""Snapshot-only quote-notional walk; no extrapolation or execution authority."""
import json
from decimal import Decimal, localcontext

TARGETS = (100, 1000, 10000)


def analyze(raw, receipt):
    from . import microstructure as m
    symbol = receipt["scope"]["instrument"]
    if m.project("depth", symbol, raw, receipt["requested_ms"], receipt["captured_ms"]) != receipt:
        raise ValueError("depth replay mismatch")
    data = json.loads(raw)
    with localcontext() as ctx:
        ctx.prec = 64
        mid = Decimal(receipt["facts"]["mid"])
        rows = []
        for side, book in (("BUY", "asks"), ("SELL", "bids")):
            levels = [(Decimal(p), Decimal(q)) for p, q in data[book]]
            for target in TARGETS:
                remaining, base = Decimal(target), Decimal(0)
                for price, quantity in levels:
                    take = min(remaining, price * quantity)
                    base += take / price
                    remaining -= take
                    if remaining == 0:
                        break
                filled = Decimal(target) - remaining
                complete = remaining == 0
                average = filled / base if complete else None
                deviation = ((average-mid)/mid if side == "BUY" else (mid-average)/mid)*10000 if complete else None
                rows.append({"side": side, "target_quote_usdt": target,
                             "observed_quote_usdt": str(filled), "complete": complete,
                             "average_price": str(average) if complete else None,
                             "mid_deviation_bps": str(deviation) if complete else None})
    return {"version": "liquidity-walk-v1", "evidence_id": receipt["evidence_id"],
            "scope": receipt["scope"], "rows": rows, "snapshot_only": True,
            "fees_included": False, "grants_execution_authority": False,
            "used_for_hypothesis": False, "decision": "WAIT"}
