"""CORE-02: read-only replay of the observed 06:00–13:00 UTC QA chain.
Run only in the existing approved restricted worker environment. No provider I/O.
"""
import json
import os
import re

from render_genesis_acceptance import runtime_dsn, GENESIS, RESEARCH
from sequence_gate import require, verify_chain, compare_memory, verify_bootstrap, SYMBOLS, STEP
from veto_research import db, contextual_agent
from veto_research.objects import configured_objects

FIRST = 1796018400000
LAST = FIRST + 7 * STEP
CUTOFF = LAST + 17 * 60 * 1000
FIRST_REVISION = "a9ddd0f1a50f255d3276fb8a2e5f0904dfa7e851"
NEXT_REVISION = "c489ceac664d068e5bafd8ce1a8429440ffebcbb"
REVISIONS = {FIRST + i * STEP: FIRST_REVISION if i < 2 else NEXT_REVISION for i in range(8)}


def main():
    require(os.getenv("VETO_AI_DB_QA_APPROVED") == "true", "EXPLICIT_QA_APPROVAL_REQUIRED")
    require(os.getenv("VETO_ACCEPT_DB_HOST") == "dpg-dbvngenf3r2c73cqcpr0-a", "NOT_QA_HOST")
    require(not os.getenv("VETO_ACCEPT_DB_ADMIN"), "ADMIN_FORBIDDEN")
    revision = os.environ["RENDER_GIT_COMMIT"]
    require(re.fullmatch(r"[a-f0-9]{40}", revision), "REPLAY_REVISION")
    os.environ["VETO_RESEARCH_DATABASE_URL"] = runtime_dsn(GENESIS, RESEARCH)
    indexed = {}
    with db.session() as conn:
        conn.execute("set transaction isolation level repeatable read, read only")
        identity = conn.execute("""select current_database() as db,current_user as login,
            pg_has_role(current_user,'veto_research_worker','USAGE') as member,
            rolsuper or rolcreatedb or rolcreaterole or rolbypassrls as privileged
            from pg_roles where rolname=current_user""").fetchone()
        require(identity == {"db":GENESIS,"login":RESEARCH[0],"member":True,
                             "privileged":False}, "NOT_RESTRICTED_WORKER")
        for symbol in SYMBOLS:
            indexed[symbol] = conn.execute("""select symbol,observed_ms,source_commit,artifact_id,
                evidence_id,raw_sha256,ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
                from genesis.market_observations where symbol=%s and state='complete'
                and observed_ms between %s and %s and finished_at<=to_timestamp(%s/1000.0)
                order by observed_ms limit 9""", (symbol,FIRST,LAST,CUTOFF)).fetchall()
    store = configured_objects()
    results = {s:verify_chain(indexed[s],s,REVISIONS,CUTOFF,
                lambda row,symbol,cutoff:contextual_agent.verify_observation(row,symbol,cutoff,store),
                compare_memory,verify_bootstrap) for s in SYMBOLS}
    print("VETO_AI_CORE02_CHAIN_GATE",json.dumps({"status":"CHAIN_REPLAY_PASS",
          "historical_cutoff_ms":CUTOFF,"replay_revision":revision,"symbols":results,
          "observation_count":sum(map(len,results.values())), "database_role":RESEARCH[0],
          "browser_verified":False,"quality_claim":"NOT_ESTABLISHED"},sort_keys=True),flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("VETO_AI_CORE02_CHAIN_HOLD",type(error).__name__,flush=True)
        raise SystemExit(1) from None
