"""Read-only private-network metadata receipt; no user rows, writes or secrets."""
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "deploy"))


def require(condition, code):
    if not condition:
        raise RuntimeError(code)


def inspect(conn, expected_db, login, group):
    conn.execute("SET TRANSACTION READ ONLY")
    conn.execute("SET LOCAL statement_timeout = '5s'")
    row = conn.execute("""
        select current_database(), current_user,
          pg_has_role(current_user,%s,'USAGE'),
          rolsuper or rolcreatedb or rolcreaterole or rolbypassrls
        from pg_roles where rolname=current_user
    """, (group,)).fetchone()
    require(row == (expected_db, login, True, False), "DB_ROLE")
    table = conn.execute("""
        select c.relrowsecurity, c.relforcerowsecurity,
          row_security_active(c.oid),
          pg_has_role(current_user,c.relowner,'MEMBER'),
          has_table_privilege(current_user,c.oid,'SELECT')
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='genesis' and c.relname='ai_dialogue_turns'
          and c.relkind='r'
    """).fetchone()
    require(table is not None, "DIALOGUE_TABLE_MISSING")
    enabled, forced, active, owner_member, can_read = table
    require(enabled and active and not owner_member and can_read, "RLS_RUNTIME_BOUNDARY")
    policies = conn.execute("""
        select policyname, permissive, cmd, roles::text, qual, with_check
        from pg_policies where schemaname='genesis'
          and tablename='ai_dialogue_turns' order by policyname
    """).fetchall()
    require(bool(policies), "DIALOGUE_POLICIES_MISSING")
    return {
        "result": "METADATA_CAPTURED_REVIEW_REQUIRED",
        "role_verified": True, "rls_enabled": enabled, "rls_forced": forced,
        "rls_active_for_runtime": active, "owner_membership": owner_member,
        "policies": [dict(zip(("name","permissive","command","roles","using","with_check"), p)) for p in policies],
        "user_rows_read": 0, "writes": 0, "two_account_acceptance": "NOT_RUN",
        "commercial_release": "HOLD"
    }


def main():
    import psycopg
    from render_genesis_acceptance import runtime_dsn, GENESIS, API
    require(not os.getenv("VETO_ACCEPT_DB_ADMIN"), "ADMIN_FORBIDDEN")
    require(os.getenv("VETO_ACCEPT_DB_HOST") == "dpg-dbvngenf3r2c73cqcpr0-a", "QA_DB_HOST")
    require(re.fullmatch("[a-f0-9]{40}", os.getenv("RENDER_GIT_COMMIT", "")), "REVISION")
    with psycopg.connect(runtime_dsn(GENESIS, API)) as conn:
        receipt = inspect(conn, GENESIS, API[0], API[1])
        from hosted_dialogue_grants_probe import inspect_grants
        receipt["column_grants"] = inspect_grants(conn)
    receipt["sha"] = os.environ["RENDER_GIT_COMMIT"]
    print("GENESIS_DIALOGUE_RLS_METADATA " + json.dumps(receipt), flush=True)
    if receipt["column_grants"]["result"] != "PASS" or not receipt["rls_forced"]:
        print("GENESIS_DIALOGUE_RLS_BEHAVIOR " + json.dumps({"result":"HOLD","reason":"METADATA_BOUNDARY"}), flush=True)
        return
    from hosted_dialogue_behavior_probe import probe
    conn = psycopg.connect(runtime_dsn(GENESIS, API))
    try:
        behavior = probe(conn, GENESIS, API[0])
    except Exception as exc:
        code = str(exc) if isinstance(exc, RuntimeError) and re.fullmatch("[A-Z_]+", str(exc)) else "BEHAVIOR_UNAVAILABLE"
        behavior = {"result":"HOLD","reason":code}
    finally:
        conn.close()
    behavior["sha"] = os.environ["RENDER_GIT_COMMIT"]
    print("GENESIS_DIALOGUE_RLS_BEHAVIOR " + json.dumps(behavior), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        code = str(exc) if isinstance(exc, RuntimeError) and re.fullmatch("[A-Z_]+", str(exc)) else "PROBE_UNAVAILABLE"
        print("GENESIS_DIALOGUE_RLS_METADATA " + json.dumps({"result":"HOLD","reason":code}), flush=True)
        sys.exit(1)
