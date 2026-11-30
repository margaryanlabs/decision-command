"""Bounded offline cohort orchestration of the existing hypothesis archive."""
from .hypothesis_archive import project, STEP
from .hypothesis_book import SYMBOLS, stamp, digest, evaluate_path

DAY = 24 * STEP
MAX_CASES = 7
STATES = ("MISSING_ORIGIN", "MISSING_OR_INVALID_BOOK", "VERIFICATION_FAILED",
          "PENDING", "INCONCLUSIVE_GAP", "RESOLVED_ABSTAINED", "RESOLVED_DIRECTIONAL")


def plan(symbol, cutoff, days=7):
    """Freeze UTC-day origins and each case's publication deadline before reading data."""
    if symbol not in SYMBOLS or not stamp(cutoff) or type(days) is not int or not 1 <= days <= MAX_CASES:
        raise ValueError("invalid cohort scope")
    end = (cutoff-STEP)//DAY*DAY
    if not stamp(end-days*DAY):
        raise ValueError("invalid cohort chronology")
    return {"version":"hypothesis-cohort-plan-v1", "symbol":symbol, "as_of_ms":cutoff,
            "days":days, "cases":[{"origin_ms":end-i*DAY, "end_ms":end-(i-1)*DAY,
                                  "cutoff_ms":end-(i-1)*DAY+STEP} for i in range(days,0,-1)]}


def review(cohort_plan, rows, objects, verify):
    """Replay a fixed cohort; all scheduled origins remain in the denominator."""
    if cohort_plan != plan(cohort_plan["symbol"],cohort_plan["as_of_ms"],cohort_plan["days"]):
        raise ValueError("cohort plan mismatch")
    cases=cohort_plan["cases"]
    if not isinstance(rows,list) or len(rows)>cohort_plan["days"]*24+1:
        raise ValueError("invalid cohort row count")
    index={}
    for row in rows:
        t,available=row["observed_ms"],row["available_ms"]
        if (not stamp(t) or not stamp(available) or t%STEP or t in index
                or not cases[0]["origin_ms"]<=t<=cases[-1]["end_ms"]
                or not t<=available<=cohort_plan["as_of_ms"]):
            raise ValueError("invalid cohort index")
        index[t]=row
    results=[]
    for case in cases:
        origin,end,cutoff=(case[k] for k in ("origin_ms","end_ms","cutoff_ms"))
        selected=[index[t] for t in range(origin,end+STEP,STEP)
                  if t in index and index[t]["available_ms"]<=cutoff]
        receipt=None
        if not selected or selected[0]["observed_ms"]!=origin:
            state="MISSING_ORIGIN"
        else:
            try:
                result=project(selected,cohort_plan["symbol"],end,cutoff,objects,verify,evaluate_path)
                if result["status"]!="OBSERVED":
                    state="MISSING_OR_INVALID_BOOK"
                else:
                    receipt=result["replay"]
                    outcome=receipt["outcome_state"]
                    state=("RESOLVED_DIRECTIONAL" if receipt["preferred_scenario"] is not None else
                           "RESOLVED_ABSTAINED") if outcome=="RESOLVED" else outcome
            except Exception:
                state="VERIFICATION_FAILED"
                receipt=None
        results.append({**case,"state":state,"replay":receipt})
    counts={state:sum(r["state"]==state for r in results) for state in STATES}
    paired=[r["replay"] for r in results if r["state"]=="RESOLVED_DIRECTIONAL"]
    preferred=sum(r["preferred_match"] is True for r in paired)
    control=sum(r["fixed_control_match"] is True for r in paired)
    return {"version":"hypothesis-cohort-review-v1","plan":cohort_plan,
            "plan_hash":digest(cohort_plan),"results":results,"results_hash":digest(results),
            "counts":counts,"scheduled_cases":len(cases),"paired_cases":len(paired),
            "preferred_matches":preferred,"fixed_control_matches":control,
            "paired_match_delta":(preferred-control)/len(paired) if paired else None,
            "comparison_state":"DESCRIPTIVE_ONLY" if paired else "NOT_SCORED",
            "limitations":["Fixed UTC daily origins; shared endpoints and historical inputs can still be dependent.",
                           "One-hour publication grace after expiry; missing final evidence can remain pending.",
                           "Paired results are conditional on resolved directional cases, not population accuracy.",
                           "Fixed no-exit control alone is not a sufficient independent benchmark."],
            "predictive_skill":"NOT_ESTABLISHED","training_performed":False,
            "decision":"WAIT","grants_execution_authority":False}


def configured(session, actor, symbol, cutoff, days=7):
    """Internal research entry point, not a new public route or scheduled job."""
    import os
    from . import contextual_agent as ca
    from .objects import configured_objects
    cohort=plan(symbol,cutoff,days)
    if os.getenv("VETO_CONTINUOUS_MARKET_ENABLED")!="true" or os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED")!="true":
        return {"status":"NOT_CONFIGURED","plan":cohort,"decision":"WAIT","grants_execution_authority":False}
    with session(actor) as conn:
        rows=conn.execute("""select observed_ms,artifact_id,evidence_id,raw_sha256,
            ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
            from genesis.market_observations where symbol=%s and state='complete'
            and observed_ms between %s and %s and finished_at<=to_timestamp(%s/1000.0)
            order by observed_ms limit %s""",(symbol,cohort["cases"][0]["origin_ms"],
            cohort["cases"][-1]["end_ms"],cutoff,days*24+2)).fetchall()
    return review(cohort,list(rows),configured_objects(),ca.verify_observation)
