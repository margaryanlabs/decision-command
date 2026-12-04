"""Mutually exclusive research scenarios on verified hourly closes, not forecasts."""
import hashlib
import json
import math
import re

STEP = 3600000
HORIZON = 24
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")


def identity(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def stamp(value):
    return type(value) is int and 10**12 <= value <= 4102444800000


def finite_price(value):
    if type(value) not in (int, float):
        return False
    try:
        return value > 0 and math.isfinite(value)
    except OverflowError:
        return False


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
        separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def build(brief):
    """Caller must have replay-verified the base brief, or just calculated it from raw."""
    from .challenge import evaluate
    challenge = evaluate(brief)
    e, c, f = (brief[k] for k in ("evidence", "context", "facts"))
    origin, known = e["observation_time_ms"], e["ingestion_time_ms"]
    if (brief["version"] != "market-brief-v1" or brief["kind"] != "VETO_MARKET_BRIEF"
            or brief["mode"] != "RULE_BASED" or c.get("instrument") not in SYMBOLS
            or c != {"instrument":c["instrument"],"venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}
            or any(e.get(k) != v for k,v in c.items()) or e.get("quality") != "VALIDATED_CLOSED_CONTIGUOUS"
            or not identity(e["id"]) or digest({k:v for k,v in e.items() if k!="id"}) != e["id"]
            or not stamp(origin) or origin % STEP or not stamp(known) or not origin <= known < origin+2*STEP
            or brief["hypothesis"]["expires_ms"] != origin+HORIZON*STEP):
        raise ValueError("invalid scenario origin")
    low, high = f["range_low_24h"], f["range_high_24h"]
    primary = challenge["primary_direction"]
    scenarios = [{"kind":kind,"status":"UNPROVEN","preferred_by_direction_rule":primary==direction if direction else False,
                  "confirmation":condition,"invalidation":invalid}
                 for kind,direction,condition,invalid in (
                     ("UP_FIRST","UP","FIRST_CLOSE_ABOVE_HIGH","FIRST_CLOSE_BELOW_LOW_OR_HORIZON_WITHOUT_EXIT"),
                     ("DOWN_FIRST","DOWN","FIRST_CLOSE_BELOW_LOW","FIRST_CLOSE_ABOVE_HIGH_OR_HORIZON_WITHOUT_EXIT"),
                     ("NO_EXIT",None,"ALL_24_CLOSES_INSIDE_INCLUSIVE_RANGE","FIRST_CLOSE_OUTSIDE_RANGE"))]
    book = {"version":"hypothesis-book-v1","scope":c,"evidence_id":e["id"],"origin_ms":origin,
            "known_at_ms":known,"expires_ms":origin+HORIZON*STEP,"low":low,"high":high,
            "primary_direction":primary,"reason_codes":challenge["reason_codes"],"scenarios":scenarios,
            "probability":None,"expected_value":None,"evidence_sufficiency":"DESCRIPTIVE_ONLY",
            "decision":"WAIT","grants_execution_authority":False}
    return {**book,"book_id":digest(book)}


def evaluate_path(book, observations, *, published_ms, as_of_ms):
    """Evaluate only independently verified, ordered, published observations supplied by caller.

    No exit implies a result only after all 24 hourly closes. A gap before resolution
    makes first-exit ordering unknown. No persistence or live scheduling here.
    """
    origin, known, expiry = (book[k] for k in ("origin_ms", "known_at_ms", "expires_ms"))
    if (book.get("version") != "hypothesis-book-v1" or book.get("decision") != "WAIT"
            or book.get("grants_execution_authority") is not False
            or digest({k:v for k,v in book.items() if k!="book_id"}) != book.get("book_id")
            or not all(stamp(t) for t in (origin,known,expiry,published_ms,as_of_ms))
            or expiry != origin+HORIZON*STEP or not origin <= known <= published_ms <= as_of_ms
            or not isinstance(observations,list) or len(observations)>HORIZON):
        raise ValueError("invalid scenario evaluation envelope")
    # A matching digest establishes content identity, not financial validity.
    scope, low, high = book.get("scope"), book.get("low"), book.get("high")
    if (origin % STEP or not identity(book.get("evidence_id"))
            or not isinstance(scope, dict) or scope.get("instrument") not in SYMBOLS
            or scope != {"instrument":scope["instrument"],"venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}
            or book.get("primary_direction") not in ("UP", "DOWN", "FLAT")
            or not all(finite_price(v) for v in (low, high))
            or not 0 < low <= high):
        raise ValueError("invalid scenario financial semantics")
    def result(state, winner=None, evidence=None):
        return {"book_id":book["book_id"],"state":state,"winner":winner,"evaluated_evidence_id":evidence,
                "as_of_ms":as_of_ms,"decision":"WAIT","grants_execution_authority":False}
    if published_ms >= origin+STEP:
        return result("INCONCLUSIVE_GAP")
    expected = origin+STEP
    seen = {book["evidence_id"]}
    for row in observations:
        t, available, price, eid = (row[k] for k in ("observed_ms","available_ms","close","evidence_id"))
        if (row["scope"] != book["scope"] or not stamp(t) or not stamp(available)
                or t % STEP or not origin<t<=expiry or not t<=available<=as_of_ms or not identity(eid) or eid in seen
                or not finite_price(price)):
            raise ValueError("invalid path observation")
        if t != expected:
            return result("INCONCLUSIVE_GAP")
        seen.add(eid)
        if price>book["high"]:
            return result("RESOLVED","UP_FIRST",eid)
        if price<book["low"]:
            return result("RESOLVED","DOWN_FIRST",eid)
        if t==expiry:
            return result("RESOLVED","NO_EXIT",eid)
        expected += STEP
    # Absence after expiry is not evidence of staying inside the range.
    return result("INCONCLUSIVE_GAP" if as_of_ms>=expiry+2*STEP else "PENDING")
