"""Bounded, explicit read of a matured scenario from completed observation memory."""
import os

STEP = 3600000


def project(rows, symbol, end, cutoff, objects, verify, evaluate):
    origin = end-24*STEP
    scope = {"instrument":symbol,"venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}
    base = {"version":"hypothesis-archive-v1","scope":scope,"as_of_ms":cutoff,
            "decision":"WAIT","grants_execution_authority":False}
    unavailable = {**base,"status":"UNAVAILABLE"}
    if not 0 <= cutoff-end < 2*STEP or len(rows)>25 or not rows or rows[0]["observed_ms"]!=origin:
        return unavailable
    first=verify(rows[0],symbol,cutoff,objects)
    book=first["brief"].get("hypothesis_book")
    if book is None or book["origin_ms"]!=origin or book["expires_ms"]!=end:
        return unavailable
    published=first["available_ms"]
    path=[]
    outcome=evaluate(book,path,published_ms=published,as_of_ms=cutoff)
    for row in rows[1:]:
        if outcome["state"]!="PENDING":
            break
        observation=verify(row,symbol,cutoff,objects)
        brief=observation["brief"]
        path.append({"scope":brief["context"],"observed_ms":row["observed_ms"],
                     "available_ms":observation["available_ms"],"close":brief["facts"]["close"],
                     "evidence_id":brief["evidence"]["id"]})
        outcome=evaluate(book,path,published_ms=published,as_of_ms=cutoff)
    resolved=path[-1] if outcome["state"]=="RESOLVED" and path else None
    return {**base,"status":"OBSERVED","book":book,"published_ms":published,"outcome":outcome,
            "evaluated_ms":resolved["observed_ms"] if resolved else None,
            "evaluated_close":resolved["close"] if resolved else None}


def configured(session, actor, symbol, cutoff):
    from . import market_brief as mb
    from . import contextual_agent as ca
    from .hypothesis_book import evaluate_path
    from .objects import configured_objects
    scope=mb.scope(symbol)
    unavailable={"version":"hypothesis-archive-v1","scope":scope,"as_of_ms":cutoff,
                 "status":"UNAVAILABLE","decision":"WAIT","grants_execution_authority":False}
    if os.getenv("VETO_CONTINUOUS_MARKET_ENABLED")!="true" or os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED")!="true":
        return unavailable
    try:
        with session(actor) as conn:
            latest=ca.observation_index(conn,symbol,cutoff)
            if latest is None or not 0<=cutoff-latest["observed_ms"]<2*STEP:
                return unavailable
            end=latest["observed_ms"]
            rows=conn.execute("""select observed_ms,artifact_id,evidence_id,raw_sha256,
                ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and observed_ms between %s and %s and finished_at<=to_timestamp(%s/1000.0)
                order by observed_ms limit 25""",(symbol,end-24*STEP,end,cutoff)).fetchall()
        if not rows or rows[0]["observed_ms"]!=end-24*STEP:
            return unavailable
        return project(rows,symbol,end,cutoff,configured_objects(),ca.verify_observation,evaluate_path)
    except Exception:
        return unavailable
