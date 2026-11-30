"""Offline evaluation of source-neutral VETO kernels on archived auxiliary candles.
Never emits a Market Brief receipt, Hypothesis Book, or production memory.
"""
import hashlib
import json
import math
from pathlib import Path
import sys
from veto_research import regime, challenge

STEP = 3600000
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")


def replay(archive):
    if (archive.get("schema") != "veto-ai-auxiliary-connector-observation/v1"
            or archive.get("status") != "NON_CANONICAL_RESEARCH_ONLY"
            or archive.get("venue") != "binance_spot"):
        raise ValueError("auxiliary Binance Spot archive required")
    cutoff = archive["cutoff_ms"]
    if type(cutoff) is not int or cutoff % STEP or not 10**12 <= cutoff <= 4102444800000:
        raise ValueError("invalid cutoff")
    datasets = archive["datasets"]
    if [d["symbol"] for d in datasets] != list(SYMBOLS):
        raise ValueError("exact three symbol archive required")
    results = []
    for dataset in datasets:
        symbol, rows = dataset["symbol"], dataset["rows"]
        if not 50 <= len(rows) <= 100:
            raise ValueError("invalid auxiliary candle count")
        bars = []
        for i, row in enumerate(rows):
            start = cutoff - (len(rows)-i)*STEP
            if len(row) != 12 or row[0] != start or row[6] != start+STEP-1:
                raise ValueError("invalid auxiliary candle timestamp")
            values = [float(v) for v in row[1:6]]
            if not all(math.isfinite(v) for v in values):
                raise ValueError("nonfinite candle value")
            bars.append((start, start+STEP, *values))
        for window in (bars[-50:-1], bars[-50:]):
            # This is an auxiliary calculation identifier, NOT canonical evidence.
            label = {"venue":"binance_spot", "symbol":symbol, "bars":window,
                     "kind":"NON_CANONICAL_RESEARCH_ONLY"}
            identity = hashlib.sha256(json.dumps(label,sort_keys=True,separators=(",",":"),allow_nan=False).encode()).hexdigest()
            reg = regime.evaluate(window, identity)
            close = window[-1][5]
            low, high = min(b[4] for b in window[-24:]), max(b[3] for b in window[-24:])
            move24 = 100*(close/window[-25][5]-1)
            groups = [b[5] for b in window if b[1] % (4*STEP) == 0]
            move4 = 100*(groups[-1]/groups[-2]-1)
            direction = lambda x: "UP" if x > 0 else "DOWN" if x < 0 else "FLAT"
            primary = direction(move24)
            rule = lambda op, threshold: {"metric":"closed_price","operator":op,"threshold":threshold}
            up, down = rule(">",high), rule("<",low)
            confirm, invalidate = (up,down) if primary=="UP" else (down,up) if primary=="DOWN" else (None,None)
            facts = {"close":close,"range_low_24h":low,"range_high_24h":high,
                     "return_24h_pct":move24,"last_complete_4h_return_pct":move4}
            assessment = challenge.evaluate({"facts":facts,"evidence":{"id":identity},
                "hypothesis":{"direction":primary,"status":"UNPROVEN","confirmation":confirm,"invalidation":invalidate},
                "timeframe_alignment":"ALIGNED" if direction(move4)==primary else "CONFLICT","decision":"WAIT"})
            results.append({"symbol":symbol,"observed_ms":window[-1][1],"auxiliary_id":identity,
                            "facts":facts,"regime":reg,"challenge":assessment})
    return {"status":"NON_CANONICAL_RESEARCH_ONLY","venue":"binance_spot","prospective":False,
            "canonical_receipt_written":False,"decision":"WAIT","results":results}


if __name__ == "__main__":
    print(json.dumps(replay(json.loads(Path(sys.argv[1]).read_text())),indent=2,allow_nan=False))
