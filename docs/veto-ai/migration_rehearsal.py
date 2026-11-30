"""Manual, transaction-only Genesis acceptance migration rehearsal. No commit path."""
import getpass
import hashlib
import os
import re
import subprocess
import sys
import warnings

MIGRATIONS = {
    "002": "a5920c675e1d2db28660a8093c50b77940dd693a",
    "003": "33fe64980b6e1d5bd4c74d8c8e1c0ad53c3ffe19",
    "004": "1a2c027452418a8c34ccbe61f18a223119cc1578",
    "005": "431a732779c08afd2e64eef3f14594f7a0d97b0d",
    "006": "cf6eece65de2ffc145f978011e73e958c056908f",
}
BASE = {"datasets", "decision_receipts", "model_reviews", "models", "research_jobs", "service_limits"}
NEW = {"market_observations", "ai_sentinel_anchors", "ai_sentinel_watches", "ai_sentinel_limits",
       "ai_worker_heartbeat", "ai_agent_usage", "ai_dialogue_turns"}
HOST = "dpg-dbvngenf3r2c73cqcpr0-a"

def require(ok, code):
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = subprocess.check_output(["git", "cat-file", "blob", oid], stderr=subprocess.DEVNULL)
        actual = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
        require(actual == oid, "SQL_HASH_MISMATCH")
        sql = raw.decode("utf-8")
        require(len(re.findall(r"(?im)^begin;\s*$", sql)) == 1 and
                len(re.findall(r"(?im)^commit;\s*$", sql)) == 1, "SQL_WRAPPER_MISMATCH")
        result[number] = re.sub(r"(?im)^(?:begin|commit);\s*$", "", sql)
    return result

def tables(c):
    return dict(c.execute("""select c.relname, c.relrowsecurity
        from pg_class c join pg_namespace n on c.relnamespace=n.oid
        where n.nspname='genesis' and c.relkind='r'""").fetchall())

def main():
    import psycopg
    from psycopg.conninfo import conninfo_to_dict
    require(sys.stdin.isatty(), "INTERACTIVE_TTY_REQUIRED")
    migrations = load_migrations()
    warnings.simplefilter("error", getpass.GetPassWarning)
    dsn = conninfo_to_dict(getpass.getpass("Rotated Internal Database URL (hidden): "))
    require(dsn.get("host") == HOST and dsn.get("dbname") == "veto_genesis_accept"
            and dsn.get("user") == "veto_genesis_migration" and dsn.get("port", "5432") == "5432"
            and bool(dsn.get("password")) and set(dsn) <= {"host", "dbname", "user", "password", "port", "sslmode"},
            "NOT_EXPECTED_ACCEPTANCE_DSN")
    with psycopg.connect(host=HOST, dbname="veto_genesis_accept", user="veto_genesis_migration",
                         password=dsn["password"], port=5432, sslmode="require", connect_timeout=5) as c:
        c.execute("set local lock_timeout='3s'")
        c.execute("set local statement_timeout='15s'")
        c.execute("set local idle_in_transaction_session_timeout='60s'")
        try:
            identity = c.execute("select current_database(), current_user, has_schema_privilege(current_user,'genesis','CREATE')").fetchone()
            require(identity == ("veto_genesis_accept", "veto_genesis_migration", True), "WRONG_DB_OR_ROLE")
            require(set(tables(c)) == BASE, "SCHEMA_NOT_EXACT_BASELINE")
            require(all(tables(c)[t] for t in BASE-{"datasets"}), "BASE_RLS_MISSING")
            require(c.execute("select pg_try_advisory_xact_lock(504736)").fetchone()[0], "MIGRATION_LOCK_BUSY")
            for number, sql in migrations.items():
                c.execute(sql, prepare=False)
                print("REHEARSED", number, flush=True)
            actual = tables(c)
            require(set(actual) == BASE|NEW and all(actual[t] for t in NEW), "SCHEMA_OR_RLS_MISMATCH")
            require(c.execute("""select relforcerowsecurity from pg_class
                where oid='genesis.ai_dialogue_turns'::regclass""").fetchone() == (True,), "DIALOGUE_FORCE_RLS_MISSING")
            print("13 TABLES VERIFIED WITHIN TRANSACTION", flush=True)
        finally:
            c.rollback()
        require(set(tables(c)) == BASE, "ROLLBACK_CATALOG_MISMATCH")
        print("DRY RUN PASS; ROLLBACK VERIFIED; DATABASE UNCHANGED")
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print("HOLD:", type(exc).__name__, exc.args[0] if isinstance(exc, ValueError) and exc.args and
              isinstance(exc.args[0],str) and re.fullmatch(r"[A-Z0-9_]+",exc.args[0]) else
              getattr(exc,"sqlstate",None) or "")
        sys.exit(1)
