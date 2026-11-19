"""Independent, post-evaluation observation scoring for registered candidate models."""
import argparse
from uuid import UUID

import numpy as np

from . import db
from .market import canonical, read_snapshot
from .objects import configured_objects
from .study import Protocol, collect_opportunities

MIN_SAMPLE = 40


def score_shadow(model, born_scope, snapshot, bars, funding, protocol):
    trained = model["evaluation"]
    if snapshot["start_ms"] < trained["holdout_stop_ms"]:
        raise ValueError("shadow dataset overlaps the original evaluation")
    if any(snapshot[key] != born_scope[key] for key in ("venue","symbol","market","interval")):
        raise ValueError("shadow dataset has a different model scope")
    cohort = collect_opportunities(bars,funding,protocol)
    if len(cohort) < MIN_SAMPLE:
        raise ValueError("shadow cohort has insufficient labelled observations")
    x=np.array([row["features"] for row in cohort])
    y=np.array([row["net_bps"] > 0 for row in cohort], dtype=float)
    weights=model["parameters"]
    baseline=weights["intercept"]
    predicted=np.clip(baseline+((x-weights["center"])/weights["scale"])@weights["weights"],0.01,0.99)
    difference=(baseline-y)**2-(predicted-y)**2
    # Preserve chronological dependence when estimating improvement.
    block=max(2,int(len(cohort)**(1/3)))
    rng=np.random.default_rng(42)
    indexes=(rng.integers(0,len(cohort),(750,(len(cohort)+block-1)//block))[...,None]+np.arange(block))%len(cohort)
    draws= difference[indexes.reshape(750,-1)[:,:len(cohort)]].mean(axis=1)
    return {"dataset_id":snapshot["id"],"n":len(cohort),"baseline_brier":float(np.mean((baseline-y)**2)),
            "challenger_brier":float(np.mean((predicted-y)**2)),"relative_loss_ci_95":np.quantile(draws,[0.025,0.975]).tolist()}


def run_review(conn, objects, candidate_id, dataset_id, reviewer, decision, justification):
    import json
    candidate=conn.execute("""
        select m.*, j.evidence, j.specification
        from genesis.models m join genesis.research_jobs j on j.id=m.research_job
        where m.id=%s and j.status='complete'
    """,(candidate_id,)).fetchone()
    snapshot=conn.execute("select manifest from genesis.datasets where id=%s",(dataset_id,)).fetchone()
    if not candidate or not snapshot or candidate["actor"]==reviewer:
        raise ValueError("an independent reviewer and verified dataset are required")
    if decision not in {"shadow_approved","shadow_rejected","research_champion_approved","revoked"} or not 20<=len(justification)<=1000:
        raise ValueError("review decision or justification is invalid")
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))",(candidate_id,))
    if decision=="research_champion_approved":
        review=conn.execute("""
            select state,evidence_hash from genesis.model_reviews where candidate=%s
              order by created_at desc,id desc limit 1
        """,(candidate_id,)).fetchone()
        if not review or review["state"]!="shadow_approved":
            raise ValueError("a current shadow approval is required for research promotion")
        shadow=json.loads(objects.get(review["evidence_hash"]))
        if shadow["dataset"]!=dataset_id or shadow["metrics"]["relative_loss_ci_95"][0]<=0:
            raise ValueError("promotion must bind to the approved shadow evidence")
    snapshot=snapshot["manifest"]
    model=json.loads(objects.get(candidate["artifact"]))
    if decision == "revoked":
        metrics=None
    else:
        scope=candidate["evidence"]["scope"]
        protocol=Protocol(**candidate["specification"]["protocol"])
        bars,funding=read_snapshot({name:objects.get(checksum) for name,checksum in snapshot["objects"].items()})
        metrics=score_shadow(model,scope,snapshot,bars,funding,protocol)
        if decision in {"shadow_approved","research_champion_approved"} and metrics["relative_loss_ci_95"][0]<=0:
            raise ValueError("the shadow comparison does not support approval")
    proof={"reviewer":str(reviewer),"candidate":candidate_id,"dataset":dataset_id,"decision":decision,
           "metrics":metrics,"justification":justification}
    artifact=objects.put(canonical(proof))
    conn.execute("""
        insert into genesis.model_reviews(candidate,reviewer,state,justification,evidence_hash)
        values(%s,%s,%s,%s,%s)
    """,(candidate_id,reviewer,decision,justification,artifact))
    return {**proof,"review_hash":artifact}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--candidate",required=True)
    parser.add_argument("--dataset",required=True)
    parser.add_argument("--operator",type=UUID,required=True)
    parser.add_argument("--decision",choices=["shadow_approved","shadow_rejected","research_champion_approved","revoked"],required=True)
    parser.add_argument("--justification",required=True)
    args=parser.parse_args()
    with db.session() as conn:
        proof=run_review(conn,configured_objects(),args.candidate,args.dataset,args.operator,args.decision,args.justification)
    print(canonical(proof).decode())


if __name__=="__main__":
    main()
