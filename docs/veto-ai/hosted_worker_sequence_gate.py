"""One bounded, read-only replay of the first two actual hosted observations."""
import os
import json
import re
from render_genesis_acceptance import runtime_dsn, GENESIS, RESEARCH
from sequence_gate import require, verify_pair, compare_memory, SYMBOLS
from veto_research import db, contextual_agent
from veto_research.objects import configured_objects

EXPECTED="a9ddd0f1a50f255d3276fb8a2e5f0904dfa7e851"
FIRST=1796018400000
SECOND=1796022000000
# Historical proof cutoff: 07:17 UTC, while the original data was fresh.
# Never claim this is a new live capture.
CUTOFF=SECOND+17*60*1000
def main():
    require(os.getenv("VETO_ACCEPT_DB_HOST")=="dpg-dbvngenf3r2c73cqcpr0-a","NOT_QA_HOST")
    require(not os.getenv("VETO_ACCEPT_DB_ADMIN"),"ADMIN_FORBIDDEN")
    require(re.fullmatch(r"[a-f0-9]{40}",os.environ["RENDER_GIT_COMMIT"]) is not None,"REPLAY_REVISION")
    os.environ["VETO_RESEARCH_DATABASE_URL"]=runtime_dsn(GENESIS,RESEARCH)
    indexed={}
    with db.session() as conn:
        conn.execute("set transaction read only")
        identity=conn.execute("""select current_database() as db,current_user as login,
          pg_has_role(current_user,'veto_research_worker','USAGE') as member,
          rolsuper or rolcreatedb or rolcreaterole or rolbypassrls as privileged
          from pg_roles where rolname=current_user""").fetchone()
        require(identity=={"db":GENESIS,"login":RESEARCH[0],"member":True,"privileged":False},"NOT_RESTRICTED_WORKER")
        for symbol in SYMBOLS:
            indexed[symbol]=conn.execute("""select symbol,observed_ms,source_commit,artifact_id,evidence_id,raw_sha256,
              ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
              from genesis.market_observations where symbol=%s and state='complete'
              and observed_ms in (%s,%s) order by observed_ms""",(symbol,FIRST,SECOND)).fetchall()
    store=configured_objects()
    results={s:verify_pair(indexed[s],s,EXPECTED,CUTOFF,
        lambda row,symbol,now:contextual_agent.verify_observation(row,symbol,now,store),compare_memory) for s in SYMBOLS}
    print("VETO_AI_PERSISTED_SEQUENCE_GATE",json.dumps({"status":"PERSISTED_SEQUENCE_PASS",
        "capture_revision":EXPECTED,"replay_revision":os.environ["RENDER_GIT_COMMIT"],"historical_cutoff_ms":CUTOFF,
        "database_role":RESEARCH[0],"symbols":results,"browser_verified":False,
        "quality_claim":"NOT_ESTABLISHED"},sort_keys=True),flush=True)
if __name__=="__main__":
    try:
        main()
    except Exception as error:
        code=error.args[0] if isinstance(error,ValueError) and error.args and isinstance(error.args[0],str) and re.fullmatch("[A-Z0-9_]+",error.args[0]) else type(error).__name__
        print("VETO_AI_PERSISTED_SEQUENCE_HOLD",code,flush=True)
