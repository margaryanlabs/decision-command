"""Restricted API-side persisted sequence and direct transactional RLS acceptance."""
import json
import os
import re
import subprocess
from pathlib import Path
from render_genesis_acceptance import runtime_dsn, GENESIS, API
from sequence_gate import require, verify_pair, compare_memory, SYMBOLS

ROOT=Path(__file__).resolve().parents[2]
def run_sequence():
    from veto_research import db, contextual_agent, market_brief
    from veto_research.objects import configured_objects
    require(os.getenv("VETO_ACCEPT_DB_HOST")=="dpg-dbvngenf3r2c73cqcpr0-a","NOT_QA_HOST")
    require(not os.getenv("VETO_ACCEPT_DB_ADMIN"),"ADMIN_FORBIDDEN")
    expected=os.environ["VETO_AI_RUNTIME_QA_REVISION"]
    require(expected=="a9ddd0f1a50f255d3276fb8a2e5f0904dfa7e851","WORKER_REVISION")
    require(re.fullmatch(r"[a-f0-9]{40}",os.environ["RENDER_GIT_COMMIT"]) is not None,"API_REVISION")
    os.environ["VETO_RESEARCH_DATABASE_URL"]=runtime_dsn(GENESIS,API)
    cutoff=market_brief.now_ms()
    indexed={}
    with db.session() as conn:
        conn.execute("set transaction read only")
        identity=conn.execute("""select current_database() as db,current_user as login,
            pg_has_role(current_user,'veto_research_api','USAGE') as member,
            rolsuper or rolcreatedb or rolcreaterole or rolbypassrls as privileged
            from pg_roles where rolname=current_user""").fetchone()
        require(identity=={"db":GENESIS,"login":API[0],"member":True,"privileged":False},"NOT_RESTRICTED_API_DB")
        for symbol in SYMBOLS:
            indexed[symbol]=list(reversed(conn.execute("""select symbol,observed_ms,source_commit,artifact_id,evidence_id,raw_sha256,
                ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and finished_at<=to_timestamp(%s/1000.0) order by observed_ms desc limit 2""",(symbol,cutoff)).fetchall()))
    store=configured_objects()
    results={s:verify_pair(indexed[s],s,expected,cutoff,
        lambda row,symbol,now:contextual_agent.verify_observation(row,symbol,now,store),compare_memory) for s in SYMBOLS}
    print("VETO_AI_PERSISTED_SEQUENCE_GATE",json.dumps({"status":"PERSISTED_SEQUENCE_PASS","source_commit":expected,
        "api_revision":os.environ["RENDER_GIT_COMMIT"],"database_role":API[0],"symbols":results,
        "browser_verified":False,"quality_claim":"NOT_ESTABLISHED"},sort_keys=True),flush=True)

def run_rls():
    # Reuse exact reviewed RLS script. Its transaction is rolled back, then
    # checked for zero residual rows. Do not pass a database URI to the child.
    result=subprocess.run(["bash",str(ROOT/"docs/veto-ai/COPY_API_SHELL_RLS_TEST.sh")],
        capture_output=True,text=True,timeout=35,check=False)
    marker="TWO ACTOR RLS PASS; ROLLBACK VERIFIED"
    require(result.returncode==0 and marker in result.stdout.splitlines(),"RLS_TEST_NOT_PASS")
    print("VETO_AI_DIRECT_RLS_GATE",json.dumps({"status":"TWO_ACTOR_RLS_PASS","rollback_verified":True,
        "worker_privilege_catalog_verified":True,"api_revision":os.environ["RENDER_GIT_COMMIT"]}),flush=True)

def main():
    for name,gate in (("PERSISTED_SEQUENCE",run_sequence),("DIRECT_RLS",run_rls)):
        try:
            gate()
        except Exception as error:
            code=error.args[0] if isinstance(error,ValueError) and error.args and isinstance(error.args[0],str) and re.fullmatch("[A-Z0-9_]+",error.args[0]) else type(error).__name__
            print("VETO_AI_"+name+"_HOLD",code,flush=True)

if __name__=="__main__":
    main()
