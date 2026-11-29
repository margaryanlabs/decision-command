"""Read-only catalog preflight for the existing dedicated Genesis acceptance services."""
import json
import os
import re
import sys

TABLES = ("datasets", "research_jobs", "decision_receipts", "models", "model_reviews", "service_limits",
          "market_observations", "ai_sentinel_anchors", "ai_sentinel_watches", "ai_sentinel_limits",
          "ai_worker_heartbeat", "ai_agent_usage", "ai_dialogue_turns")
RLS_TABLES = set(TABLES) - {"datasets"}
ROLES = {"api": ("veto_genesis_api_login", "veto_research_api", "VETO_ACCEPT_API_PASSWORD"),
         "worker": ("veto_genesis_research_login", "veto_research_worker", "VETO_ACCEPT_RESEARCH_PASSWORD")}
FLAGS = ("VETO_CONTINUOUS_MARKET_ENABLED", "VETO_MARKET_BRIEF_SOURCE_APPROVED",
         "VETO_AI_OBSERVATORY_ENABLED", "VETO_CONTEXTUAL_AGENT_ENABLED", "VETO_AI_DIALOGUE_STORAGE_ENABLED")


def inspect(conn, role):
    login, group, _ = ROLES[role]
    conn.execute("set transaction read only")
    conn.execute("set local statement_timeout = '5s'")
    identity = conn.execute("""select current_database(), current_user,
        pg_has_role(current_user,%s,'USAGE'),
        rolsuper or rolcreatedb or rolcreaterole or rolbypassrls
        from pg_roles where rolname=current_user""", (group,)).fetchone()
    if identity != ("veto_genesis_accept", login, True, False):
        raise ValueError("NOT_DEDICATED_RESTRICTED_QA")
    rows = conn.execute("""select c.relname,c.relrowsecurity,c.relforcerowsecurity
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='genesis' and c.relkind='r' and c.relname=any(%s)""", (list(TABLES),)).fetchall()
    existing = {r[0]: {"rls":r[1],"forced":r[2]} for r in rows}
    missing = sorted(set(TABLES)-set(existing))
    rls_missing = sorted(t for t in RLS_TABLES if t in existing and not existing[t]["rls"])
    policies = conn.execute("""select tablename,policyname,cmd from pg_policies
        where schemaname='genesis' and tablename=any(%s) order by tablename,policyname""", (list(TABLES),)).fetchall()
    grants = None
    if "ai_dialogue_turns" in existing:
        grants = conn.execute("""select
            has_table_privilege('veto_research_api','genesis.ai_dialogue_turns','SELECT'),
            has_table_privilege('veto_research_api','genesis.ai_dialogue_turns','DELETE'),
            has_column_privilege('veto_research_api','genesis.ai_dialogue_turns','state','UPDATE'),
            has_column_privilege('veto_research_api','genesis.ai_dialogue_turns','question','UPDATE'),
            has_any_column_privilege('veto_research_worker','genesis.ai_dialogue_turns','SELECT'),
            has_any_column_privilege('veto_research_worker','genesis.ai_dialogue_turns','INSERT'),
            has_any_column_privilege('veto_research_worker','genesis.ai_dialogue_turns','UPDATE'),
            has_table_privilege('veto_research_worker','genesis.ai_dialogue_turns','DELETE')""").fetchone()
    expected_policies = {"ai_dialogue_read","ai_dialogue_insert","ai_dialogue_finish","ai_dialogue_delete"}
    dialogue_policy_ok = expected_policies == {r[1] for r in policies if r[0]=="ai_dialogue_turns"}
    metadata_ok = (not missing and not rls_missing and existing.get("ai_dialogue_turns",{}).get("forced") is True
                   and grants == (True,True,True,False,False,False,False,False) and dialogue_policy_ok)
    return {"status":"CATALOG_READY" if metadata_ok else "CATALOG_HOLD",
            "database":"veto_genesis_accept","role":role,"restricted_identity":True,
            "missing_tables":missing,"missing_rls":rls_missing,
            "dialogue_forced_rls":existing.get("ai_dialogue_turns",{}).get("forced"),
            "dialogue_expected_grants":grants == (True,True,True,False,False,False,False,False),
            "dialogue_expected_policy_names":dialogue_policy_ok,
            "policies":[list(r) for r in policies],"transactional_rls_verified":False,
            "live_sequence_verified":False}


def main():
    import psycopg
    from psycopg.conninfo import make_conninfo
    if len(sys.argv)!=2 or sys.argv[1] not in ROLES or os.getenv("VETO_AI_DB_QA_APPROVED")!="true":
        raise ValueError("EXPLICIT_QA_APPROVAL_REQUIRED")
    role=sys.argv[1]
    login,_,password_key=ROLES[role]
    dsn=make_conninfo(host=os.environ["VETO_ACCEPT_DB_HOST"],port=5432,dbname="veto_genesis_accept",
                      user=login,password=os.environ[password_key],sslmode="require",connect_timeout=5)
    with psycopg.connect(dsn) as conn:
        report=inspect(conn,role)
    revision=os.getenv("RENDER_GIT_COMMIT","")
    report["runtime_revision"]=revision if re.fullmatch(r"[a-f0-9]{40}",revision) else None
    report["flags"]={k:os.getenv(k)=="true" for k in FLAGS}
    report["shared_object_storage_configured"]=all(os.getenv(k) for k in
        ("VETO_RESEARCH_S3_ENDPOINT","VETO_RESEARCH_S3_BUCKET")) and not bool(os.getenv("VETO_RESEARCH_LOCAL_OBJECTS"))
    print(json.dumps(report,sort_keys=True))
    return 0 if report["status"]=="CATALOG_READY" else 2


if __name__=="__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print("HOLD:",type(exc).__name__)
        sys.exit(1)
