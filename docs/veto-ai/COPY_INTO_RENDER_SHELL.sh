(
  umask 077
  qa_script=$(mktemp /tmp/veto-migration-XXXXXX.py) || exit 1
  trap 'rm -f "$qa_script"' EXIT
  cat > "$qa_script" <<'VETO_MIGRATION_PY'
"""Manual, transaction-only Genesis acceptance migration rehearsal. No commit path."""
import getpass
import hashlib
import os
import re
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

SQL_BY_HASH = {
    "a5920c675e1d2db28660a8093c50b77940dd693a": r'''-- PROPOSED ONLY: dedicated Genesis research database, after 001_genesis.sql.
-- Never auto-apply from worker/bootstrap. Review role grants and backup first.
begin;
create table genesis.market_observations (
    symbol text not null check (symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
    observed_ms bigint not null check (observed_ms >= 1000000000000 and observed_ms % 3600000 = 0),
    source_commit text not null check (source_commit ~ '^[0-9a-f]{40}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
    state text not null default 'reserved' check (state in ('reserved','complete','failed')),
    created_at timestamptz not null default clock_timestamp(),
    finished_at timestamptz,
    artifact_id text check (artifact_id ~ '^[0-9a-f]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
    evidence_id text check (evidence_id ~ '^[0-9a-f]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
    raw_sha256 text check (raw_sha256 ~ '^[0-9a-f]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
    elapsed_ms double precision check (elapsed_ms >= 0 and elapsed_ms < 'Infinity'::float8),
    failure_code text check (failure_code in ('SOURCE_HTTP','EVIDENCE_REJECTED','STORAGE_OR_RUNTIME')),
    primary key (symbol, observed_ms),
    unique (symbol, observed_ms, evidence_id),
    check (
        (state = 'reserved' and finished_at is null and artifact_id is null and evidence_id is null
           and raw_sha256 is null and elapsed_ms is null and failure_code is null)
        or (state = 'complete' and finished_at is not null and artifact_id is not null and evidence_id is not null
           and raw_sha256 is not null and elapsed_ms is not null and failure_code is null)
        or (state = 'failed' and finished_at is not null and artifact_id is null and evidence_id is null
           and raw_sha256 is null and elapsed_ms is not null and failure_code is not null)
    )
);
create index market_observations_history on genesis.market_observations (symbol,observed_ms desc)
    where state = 'complete';
alter table genesis.market_observations enable row level security;
revoke all on genesis.market_observations from public;
grant select on genesis.market_observations to veto_research_worker;
grant insert(symbol,observed_ms,source_commit) on genesis.market_observations to veto_research_worker;
grant update(state,finished_at,artifact_id,evidence_id,raw_sha256,elapsed_ms,failure_code)
    on genesis.market_observations to veto_research_worker;
create policy market_observation_worker_read on genesis.market_observations
    for select to veto_research_worker using (true);
create policy market_observation_worker_reserve on genesis.market_observations
    for insert to veto_research_worker with check (state = 'reserved');
create policy market_observation_worker_finish on genesis.market_observations
    for update to veto_research_worker using (state = 'reserved')
    with check (state in ('complete','failed'));
-- No API/reviewer grant yet. No actor data, orders, model promotion or account information.
commit;
''',
    "33fe64980b6e1d5bd4c74d8c8e1c0ad53c3ffe19": r'''-- PROPOSED ONLY: dedicated Genesis research database, after 002 market observations.
-- Resolve migration numbering with parallel Council work. No automatic application.
begin;
create table genesis.ai_sentinel_anchors (
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 observed_ms bigint not null check(observed_ms>=1000000000000 and observed_ms%3600000=0),
 evidence_id text not null check(evidence_id~'^[a-f0-9]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
 close_price double precision not null check(close_price>0 and close_price<=1e12),
 primary key(symbol,observed_ms),
 unique(symbol,observed_ms,evidence_id),
 foreign key(symbol,observed_ms,evidence_id) references genesis.market_observations(symbol,observed_ms,evidence_id)
);
create table genesis.ai_sentinel_watches (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null, request_key uuid not null,
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 direction text not null check(direction in ('UP','DOWN')),
 confirmation double precision not null check(confirmation>0 and confirmation<=1e12),
 invalidation double precision not null check(invalidation>0 and invalidation<=1e12),
 hours integer not null check(hours between 1 and 24),
 anchor_evidence_id text not null check(anchor_evidence_id~'^[a-f0-9]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
 anchor_ms bigint not null, created_ms bigint not null, expires_ms bigint not null,
 state text not null default 'WATCHING' check(state in ('WATCHING','CONFIRMED','INVALIDATED','EXPIRED','DATA_GAP','CANCELLED')),
 last_observed_ms bigint not null,
 last_evidence_id text not null check(last_evidence_id~'^[a-f0-9]{64}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
 last_close double precision not null check(last_close>0 and last_close<=1e12),
 unique(actor,request_key),
 foreign key(symbol,anchor_ms,anchor_evidence_id) references genesis.ai_sentinel_anchors(symbol,observed_ms,evidence_id),
 foreign key(symbol,last_observed_ms,last_evidence_id) references genesis.ai_sentinel_anchors(symbol,observed_ms,evidence_id),
 check(anchor_ms<=created_ms and created_ms<anchor_ms+3600000),
 check(expires_ms=anchor_ms+hours::bigint*3600000),
 check(last_observed_ms>=anchor_ms and last_observed_ms%3600000=0),
 check((direction='UP' and confirmation>invalidation) or (direction='DOWN' and confirmation<invalidation))
);
create index ai_sentinel_owner_idx on genesis.ai_sentinel_watches(actor,created_ms desc);
create index ai_sentinel_pending_idx on genesis.ai_sentinel_watches(symbol,last_observed_ms,created_ms) where state='WATCHING';
alter table genesis.ai_sentinel_anchors enable row level security;
alter table genesis.ai_sentinel_watches enable row level security;
revoke all on genesis.ai_sentinel_anchors,genesis.ai_sentinel_watches from public;
grant select on genesis.ai_sentinel_anchors to veto_research_api,veto_research_worker;
grant insert on genesis.ai_sentinel_anchors to veto_research_worker;
grant select on genesis.ai_sentinel_watches to veto_research_api,veto_research_worker;
grant insert(actor,request_key,symbol,direction,confirmation,invalidation,hours,anchor_evidence_id,anchor_ms,created_ms,expires_ms,last_observed_ms,last_evidence_id,last_close)
 on genesis.ai_sentinel_watches to veto_research_api;
grant update(state) on genesis.ai_sentinel_watches to veto_research_api;
grant update(state,last_observed_ms,last_evidence_id,last_close) on genesis.ai_sentinel_watches to veto_research_worker;
create policy ai_sentinel_anchor_api on genesis.ai_sentinel_anchors for select to veto_research_api using(true);
create policy ai_sentinel_anchor_worker on genesis.ai_sentinel_anchors to veto_research_worker using(true) with check(true);
create policy ai_sentinel_owner_read on genesis.ai_sentinel_watches for select to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
create policy ai_sentinel_owner_insert on genesis.ai_sentinel_watches for insert to veto_research_api
 with check(actor::text=current_setting('genesis.actor',true) and state='WATCHING' and last_observed_ms=anchor_ms and last_evidence_id=anchor_evidence_id
   and exists(select 1 from genesis.ai_sentinel_anchors a
      where a.symbol=ai_sentinel_watches.symbol and a.observed_ms=anchor_ms
        and a.evidence_id=anchor_evidence_id and a.close_price=last_close
        and ((direction='UP' and invalidation<a.close_price and a.close_price<confirmation)
          or (direction='DOWN' and confirmation<a.close_price and a.close_price<invalidation))));
create policy ai_sentinel_owner_cancel on genesis.ai_sentinel_watches for update to veto_research_api
 using(actor::text=current_setting('genesis.actor',true) and state='WATCHING')
 with check(actor::text=current_setting('genesis.actor',true) and state='CANCELLED');
create policy ai_sentinel_worker_read on genesis.ai_sentinel_watches for select to veto_research_worker using(true);
create policy ai_sentinel_worker_update on genesis.ai_sentinel_watches for update to veto_research_worker
 using(state='WATCHING') with check(state in ('WATCHING','CONFIRMED','INVALIDATED','EXPIRED','DATA_GAP'));
create table genesis.ai_sentinel_limits(
 actor uuid not null, day date not null,
 used integer not null check(used between 1 and 30),
 primary key(actor,day)
);
alter table genesis.ai_sentinel_limits enable row level security;
revoke all on genesis.ai_sentinel_limits from public;
grant select,insert on genesis.ai_sentinel_limits to veto_research_api;
grant update(used) on genesis.ai_sentinel_limits to veto_research_api;
create policy ai_sentinel_limit_owner on genesis.ai_sentinel_limits to veto_research_api
 using(actor::text=current_setting('genesis.actor',true))
 with check(actor::text=current_setting('genesis.actor',true));
commit;
''',
    "1a2c027452418a8c34ccbe61f18a223119cc1578": r'''-- PROPOSED ONLY. Apply on dedicated Genesis DB after observation and Sentinel migrations.
begin;
grant select(symbol,observed_ms,artifact_id,evidence_id,raw_sha256,finished_at,state)
 on genesis.market_observations to veto_research_api;
create policy market_observation_api_completed on genesis.market_observations
 for select to veto_research_api using(state='complete' and finished_at<=clock_timestamp());
-- No API writes or actor-specific data grants added. Object read credentials
-- must be separately reviewed; never hand a broad worker write credential to API.
commit;
''',
    "431a732779c08afd2e64eef3f14594f7a0d97b0d": r'''-- PROPOSED ONLY. Dedicated Genesis DB; after 002 and 004. Review parallel migration numbering.
begin;
create table genesis.ai_worker_heartbeat(
 component text primary key check(component='genesis_research'),
 source_commit text not null check(source_commit~'^[0-9a-f]{40}
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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
),
 heartbeat_at timestamptz not null
);
alter table genesis.ai_worker_heartbeat enable row level security;
revoke all on genesis.ai_worker_heartbeat from public;
grant select on genesis.ai_worker_heartbeat to veto_research_api,veto_research_worker;
grant insert,update on genesis.ai_worker_heartbeat to veto_research_worker;
create policy ai_heartbeat_read on genesis.ai_worker_heartbeat for select to veto_research_api using(true);
create policy ai_heartbeat_worker on genesis.ai_worker_heartbeat to veto_research_worker using(true) with check(true);
-- Include failure/reservation metadata in common operational counts, not private records.
grant select(elapsed_ms) on genesis.market_observations to veto_research_api;
create policy ai_observatory_slots on genesis.market_observations for select to veto_research_api
 using(state in ('reserved','failed'));
create table genesis.ai_agent_usage(
 actor uuid not null, day date not null, requests bigint not null check(requests>0),
 planner_attempts bigint not null check(planner_attempts>=0 and planner_attempts<=requests),
 primary key(actor,day)
);
alter table genesis.ai_agent_usage enable row level security;
revoke all on genesis.ai_agent_usage from public;
grant select,insert on genesis.ai_agent_usage to veto_research_api;
grant update(requests,planner_attempts) on genesis.ai_agent_usage to veto_research_api;
create policy ai_usage_owner on genesis.ai_agent_usage to veto_research_api
 using(actor::text=current_setting('genesis.actor',true))
 with check(actor::text=current_setting('genesis.actor',true));
commit;
''',
    "cf6eece65de2ffc145f978011e73e958c056908f": r'''-- PROPOSED ONLY. Dedicated Genesis QA, review numbering and retention before release.
begin;
create table genesis.ai_dialogue_turns(
 actor uuid not null, conversation_id uuid not null, request_id uuid not null,
 reservation_id uuid not null default gen_random_uuid(),
 ordinal integer not null check(ordinal between 1 and 20),
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 locale text not null check(locale in ('ru','en')),
 question text not null check(char_length(question) between 3 and 1600),
 include_previous boolean not null,
 state text not null default 'pending' check(state in ('pending','complete','failed')),
 reply jsonb,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,conversation_id,request_id),
 unique(actor,conversation_id,ordinal),
 check((state='complete' and reply is not null and jsonb_typeof(reply)='object'
   and octet_length(reply::text)<=524288) or (state in ('pending','failed') and reply is null))
);
alter table genesis.ai_dialogue_turns enable row level security;
alter table genesis.ai_dialogue_turns force row level security;
revoke all on genesis.ai_dialogue_turns from public;
grant select,delete on genesis.ai_dialogue_turns to veto_research_api;
grant insert(actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
 on genesis.ai_dialogue_turns to veto_research_api;
grant update(state,reply) on genesis.ai_dialogue_turns to veto_research_api;
create policy ai_dialogue_read on genesis.ai_dialogue_turns for select to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
create policy ai_dialogue_insert on genesis.ai_dialogue_turns for insert to veto_research_api
 with check(actor::text=current_setting('genesis.actor',true) and state='pending');
create policy ai_dialogue_finish on genesis.ai_dialogue_turns for update to veto_research_api
 using(actor::text=current_setting('genesis.actor',true) and state='pending')
 with check(actor::text=current_setting('genesis.actor',true) and state in ('complete','failed'));
create policy ai_dialogue_delete on genesis.ai_dialogue_turns for delete to veto_research_api
 using(actor::text=current_setting('genesis.actor',true));
commit;
''',
}

def require(ok, code):
    if not ok:
        raise ValueError(code)

def load_migrations():
    result = {}
    for number, oid in MIGRATIONS.items():
        raw = SQL_BY_HASH[oid].encode("utf-8")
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

VETO_MIGRATION_PY
  python "$qa_script"
)
