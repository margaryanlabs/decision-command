"""Fail-closed production HELIX worker bootstrapping.

The Render Blueprint supplies a short-lived database-owner DSN via a private
fromDatabase reference. This launcher applies the two scoped schemas, creates
a LOGIN role with *only* the veto_helix_worker grants, then replaces its own
process with the Spot/Futures scheduler after deleting all owner credentials
from the child environment. Never turn on dispatch as part of bootstrapping.
"""
import logging
import os
from pathlib import Path
import sys

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo

LOG = logging.getLogger("helix.bootstrap")
EXPECTED_DB = "veto_helix_execution_live"
RUNTIME_ROLE = "veto_helix_worker_login"
BASE = Path(__file__).resolve().parent.parent / "migrations"


def _exists(conn, name: str) -> bool:
    return bool(conn.execute("select to_regclass(%s) is not null", (name,)).fetchone()[0])


def _has_function(conn, identity: str) -> bool:
    return bool(conn.execute("select to_regprocedure(%s) is not null", (identity,)).fetchone()[0])


def _apply(conn, name: str) -> None:
    statement = (BASE / name).read_text(encoding="utf-8")
    conn.execute(statement)
    LOG.info("helix_execution_migration_applied file=%s", name)


def _schema_bootstrap(conn) -> None:
    tables = ["helix_execution.spot_mandates", "helix_execution.spot_decisions"]
    if not any(_exists(conn, name) for name in tables):
        if conn.execute("select 1 from pg_namespace where nspname='helix_execution'").fetchone():
            raise RuntimeError("HELIX_EXECUTION_SCHEMA_PARTIAL")
        _apply(conn, "001_spot_worker.sql")
    if not all(_exists(conn, name) for name in tables) or not _has_function(
        conn, "helix_execution.lock_spot_mandate(uuid)"
    ):
        raise RuntimeError("HELIX_EXECUTION_BASE_INCOMPLETE")

    has_column = bool(conn.execute("""
        select 1 from information_schema.columns
        where table_schema='helix_execution' and table_name='spot_decisions'
          and column_name='reconcile_after'
    """).fetchone())
    has_recovery = _has_function(conn, "helix_execution.claim_spot_reconciliation()")
    if not has_column and not has_recovery:
        _apply(conn, "002_spot_reconciliation_queue.sql")
    elif has_column != has_recovery:
        raise RuntimeError("HELIX_EXECUTION_RECOVERY_PARTIAL")
    if not _has_function(conn, "helix_execution.claim_spot_reconciliation()"):
        raise RuntimeError("HELIX_EXECUTION_RECOVERY_MISSING")


def _runtime_role(conn, password: str) -> None:
    if not conn.execute(
        "select 1 from pg_roles where rolname=%s", (RUNTIME_ROLE,)
    ).fetchone():
        conn.execute(sql.SQL("create role {} login").format(sql.Identifier(RUNTIME_ROLE)))
    conn.execute(
        sql.SQL("alter role {} login password {}").format(
            sql.Identifier(RUNTIME_ROLE), sql.Literal(password)
        )
    )
    conn.execute(
        sql.SQL("grant veto_helix_worker to {}").format(sql.Identifier(RUNTIME_ROLE))
    )
    current_db = conn.execute("select current_database()").fetchone()[0]
    conn.execute(
        sql.SQL("grant connect on database {} to {}").format(
            sql.Identifier(current_db), sql.Identifier(RUNTIME_ROLE)
        )
    )


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    admin_dsn = os.environ.get("VETO_HELIX_DATABASE_ADMIN_URL", "")
    password = os.environ.get("VETO_HELIX_WORKER_PASSWORD", "")
    if not admin_dsn or len(password) < 28:
        raise RuntimeError("HELIX_DATABASE_BOOTSTRAP_SECRETS_MISSING")
    with psycopg.connect(admin_dsn, autocommit=True, connect_timeout=8) as conn:
        actual_db = conn.execute("select current_database()").fetchone()[0]
        if actual_db != EXPECTED_DB:
            raise RuntimeError("HELIX_DATABASE_WRONG_PROJECT")
        _schema_bootstrap(conn)
        _runtime_role(conn, password)
    config = conninfo_to_dict(admin_dsn)
    config["user"] = RUNTIME_ROLE
    config["password"] = password
    # Preserve Render's internal connection host and SSL settings.
    worker_dsn = make_conninfo(**config)
    with psycopg.connect(worker_dsn, connect_timeout=8) as conn:
        conn.execute("select account_id from helix_execution.spot_mandates limit 0")
        conn.execute("select id from helix_execution.spot_decisions limit 0")
        if not _has_function(conn, "helix_execution.claim_spot_reconciliation()"):
            raise RuntimeError("HELIX_RUNTIME_RECONCILIATION_FORBIDDEN")
    env = dict(os.environ)
    env.pop("VETO_HELIX_DATABASE_ADMIN_URL", None)
    env.pop("VETO_HELIX_WORKER_PASSWORD", None)
    env["VETO_HELIX_EXECUTION_DATABASE_URL"] = worker_dsn
    LOG.info("helix_execution_bootstrap_ok role=%s mode=worker_only", RUNTIME_ROLE)
    os.execve(sys.executable, [sys.executable, "-m", "helix_execution.spot"], env)


if __name__ == "__main__":
    main()
