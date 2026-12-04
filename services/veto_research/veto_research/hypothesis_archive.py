"""Bounded, explicit read of a matured scenario from completed observation memory."""
import os

STEP = 3600000


def replay_receipt(book, path, outcome, published_ms, cutoff):
    """Describe a single verified replay and fixed controls, not model accuracy."""
    from .hypothesis_book import digest
    state = outcome["state"]
    winner = outcome.get("winner")
    if state not in ("PENDING", "INCONCLUSIVE_GAP", "RESOLVED"):
        raise ValueError("unknown replay outcome")
    if state == "RESOLVED":
        if winner not in ("UP_FIRST", "DOWN_FIRST", "NO_EXIT") or not path:
            raise ValueError("invalid resolved replay")
    elif winner is not None:
        raise ValueError("unresolved replay has winner")
    # The direction preference is frozen at publication. FLAT is an abstention,
    # not a retrospective prediction of NO_EXIT.
    preferred = {"UP":"UP_FIRST", "DOWN":"DOWN_FIRST"}.get(book.get("primary_direction"))
    control = "NO_EXIT"
    comparable = state == "RESOLVED" and preferred is not None
    return {"version":"hypothesis-replay-receipt-v1",
            "scope":"SINGLE_MATURED_ORIGIN",
            "origin_evidence_id":book.get("evidence_id"),
            "book_id":book.get("book_id"),"published_ms":published_ms,
            "as_of_ms":cutoff,"path_rows_read":len(path),
            "path_evidence_ids":[row["evidence_id"] for row in path],
            "path_fingerprint":digest({"book":book,"published_ms":published_ms,
                                       "as_of_ms":cutoff,"path":path,"outcome":outcome}),
            "outcome_state":state,"winner":winner,
            "preferred_scenario":preferred,"fixed_control_scenario":control,
            "preferred_match":winner==preferred if comparable else None,
            "fixed_control_match":winner==control if comparable else None,
            "comparison_state":"SINGLE_PAIRED_CASE" if comparable else "NOT_SCORED",
            "predictive_skill":"NOT_ESTABLISHED","training_performed":False,
            "decision":"WAIT","grants_execution_authority":False}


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
            "evaluated_close":resolved["close"] if resolved else None,
            "replay":replay_receipt(book,path,outcome,published,cutoff)}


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
