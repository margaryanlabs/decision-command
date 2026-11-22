"""Initialize and check dedicated Render acceptance resources."""
import json
import os
from pathlib import Path
import signal
import sys
from threading import Event

import httpx
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo

ROOT = Path(__file__).resolve().parents[1]
GENESIS = "veto_genesis_accept"
HELIX = "veto_helix_accept"
API = ("veto_genesis_api_login", "veto_research_api", "VETO_ACCEPT_API_PASSWORD")
RESEARCH = ("veto_genesis_research_login", "veto_research_worker", "VETO_ACCEPT_RESEARCH_PASSWORD")
EXECUTION = ("veto_helix_worker_login", "veto_helix_worker", "VETO_ACCEPT_HELIX_PASSWORD")


def runtime_dsn(db, identity):
    username, _, password_key = identity
    return make_conninfo(
        host=os.environ["VETO_ACCEPT_DB_HOST"], port=5432, dbname=db, user=username,
        password=os.environ[password_key], sslmode="require", connect_timeout=5,
    )


def verify_role(db, identity, table):
    with psycopg.connect(runtime_dsn(db, identity)) as conn:
        row = conn.execute(
            "select current_database(), current_user, pg_has_role(current_user, %s, 'USAGE'), "
            "rolsuper or rolcreatedb or rolcreaterole or rolbypassrls "
            "from pg_roles where rolname=current_user", (identity[1],),
        ).fetchone()
        if row != (db, identity[0], True, False):
            raise RuntimeError("unexpected database role")
        if not conn.execute("select has_table_privilege(current_user, %s, 'SELECT')", (table,)).fetchone()[0]:
            raise RuntimeError("required database grant missing")


def initialize(db, migration, grants):
    admin = os.getenv("VETO_ACCEPT_DB_ADMIN")
    if not admin:
        verify_role(db, grants[0][0], grants[0][1])
        return
    stop = Event()
    for attempt in range(24):
        try:
            connection = psycopg.connect(admin, connect_timeout=5, sslmode="require", autocommit=True)
            break
        except psycopg.OperationalError:
            if attempt == 23:
                raise RuntimeError("acceptance database unavailable") from None
            stop.wait(3)
    with connection as conn, conn.transaction():
        if conn.execute("select current_database()").fetchone()[0] != db:
            raise RuntimeError("refusing to initialize a different database")
        conn.execute("select pg_advisory_xact_lock(70384129)")
        conn.execute("set local lock_timeout = '10s'")
        conn.execute("set local statement_timeout = '60s'")
        source = migration.read_text().splitlines()
        source = [line for line in source if line.strip().lower() not in {"begin;", "commit;"}]
        if conn.execute("select to_regclass(%s)", (grants[0][1],)).fetchone()[0] is None:
            conn.execute("\n".join(source))
        for (login, group, password_key), _ in grants:
            verifier = conn.pgconn.encrypt_password(
                os.environ[password_key].encode(), login.encode(), b"scram-sha-256",
            ).decode()
            if not conn.execute("select 1 from pg_roles where rolname=%s", (login,)).fetchone():
                conn.execute(sql.SQL("create role {} login password {}").format(sql.Identifier(login), sql.Literal(verifier)))
            else:
                conn.execute(sql.SQL("alter role {} password {}").format(sql.Identifier(login), sql.Literal(verifier)))
            conn.execute(sql.SQL("grant {} to {}").format(sql.Identifier(group), sql.Identifier(login)))
    for identity, table in grants:
        verify_role(db, identity, table)
    print("acceptance_database_initialized", db, flush=True)


def run(module, directory, db, identity, dsn_key, args=(), smoke_step=None):
    env = {key: val for key, val in os.environ.items() if not key.startswith("VETO_ACCEPT_")}
    env[dsn_key] = runtime_dsn(db, identity)
    os.chdir(ROOT / "services" / directory)
    if smoke_step and os.getenv("VETO_ACCEPT_GENESIS_SMOKE") == "true":
        from subprocess import run as run_child

        run_child([sys.executable, "-m", "veto_research.acceptance", smoke_step], env=env, check=True)
    os.execve(sys.executable, [sys.executable, "-m", module, *args], env)


def research_probe():
    stop = Event()
    for sig in (signal.SIGTERM, signal.SIGINT):
        signal.signal(sig, lambda *_: stop.set())
    api = "http://" + os.environ["VETO_ACCEPT_API_HOSTPORT"]
    while not stop.is_set():
        try:
            verify_role(GENESIS, RESEARCH, "genesis.research_jobs")
            with httpx.Client(timeout=5, follow_redirects=False, trust_env=False) as client:
                response = client.get(api + "/health")
                response.raise_for_status()
                if response.json() != {"status": "ok", "ai_enabled": False}:
                    raise RuntimeError("unexpected hosted health")
                if client.get(api + "/v1/workspace").status_code != 404:
                    raise RuntimeError("unauthenticated private API response was not blocked")
            print("genesis_acceptance_db_api_ok storage_pending ai_disabled", flush=True)
            stop.wait(60)
        except (psycopg.Error, httpx.HTTPError, ValueError, RuntimeError):
            print("genesis_acceptance_waiting_for_db_or_api", flush=True)
            stop.wait(5)


def helix_preflight():
    # Acceptance never uses a production trading credential. Even the database
    # observation below is executed through the restricted worker login.
    verify_role(HELIX, EXECUTION, "helix_execution.spot_mandates")
    with psycopg.connect(runtime_dsn(HELIX, EXECUTION)) as conn:
        conn.execute("set transaction read only")
        row = conn.execute(
            """select
                 (select count(*) from helix_execution.spot_mandates),
                 (select count(*) from helix_execution.spot_decisions
                  where disposition in ('dispatch_claimed', 'reconcile')),
                 coalesce(has_function_privilege(current_user,
                    to_regprocedure('helix_execution.claim_spot_reconciliation()'), 'EXECUTE'), false)
            """
        ).fetchone()
    web = {"healthHttp": None, "chartsOnly": False, "rejectsUnauthenticatedWorker": False}
    with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
        try:
            health = client.get("https://vetointelligence.com/api/charts-server-health")
            web["healthHttp"] = health.status_code
            if health.status_code == 200:
                body = health.json()
                web["chartsOnly"] = body.get("chartsIdentity") == "CHARTS_ONLY"
                web["backendSha"] = body.get("deployment")
            # Deliberately no worker credential. The route denies this before
            # touching stored orders or evaluating a strategy.
            denied = client.post("https://vetointelligence.com/api/charts-perpetual-worker")
            web["rejectsUnauthenticatedWorker"] = denied.status_code == 404
        except (httpx.HTTPError, ValueError, AttributeError):
            pass
    print("helix_acceptance_preflight", json.dumps({
        "commit": os.getenv("RENDER_GIT_COMMIT"),
        "database": HELIX, "restrictedRole": True, "mandates": row[0],
        "pendingReconciliation": row[1], "recoverySchemaReady": row[2],
        "liveDispatch": False, "backend": web,
    }), flush=True)
    from subprocess import CalledProcessError, TimeoutExpired, run as run_child

    try:
        result = run_child([sys.executable, "-m", "helix_execution.spot", "--probe-egress"],
                           cwd=ROOT / "services" / "helix_execution", capture_output=True,
                           text=True, timeout=30, check=True)
        print("helix_acceptance_public_venues", json.dumps(json.loads(result.stdout)), flush=True)
    except (CalledProcessError, TimeoutExpired, ValueError):
        print("helix_acceptance_public_venues_failed", flush=True)


def main(action):
    if action == "bootstrap-genesis":
        initialize(GENESIS, ROOT / "services/veto_research/migrations/001_genesis.sql",
                   ((API, "genesis.datasets"), (RESEARCH, "genesis.research_jobs")))
    elif action == "bootstrap-helix":
        initialize(HELIX, ROOT / "services/helix_execution/migrations/001_spot_worker.sql",
                   ((EXECUTION, "helix_execution.spot_mandates"),))
    elif action == "api":
        run("uvicorn", "veto_research", GENESIS, API, "VETO_RESEARCH_DATABASE_URL",
            ("veto_research.api:app", "--host", "0.0.0.0", "--port", os.getenv("PORT", "10000")),
            smoke_step="verify")
    elif action == "research":
        if os.getenv("VETO_ACCEPT_RESEARCH_PROBE_ONLY") == "true":
            research_probe()
        else:
            run("veto_research.worker", "veto_research", GENESIS, RESEARCH, "VETO_RESEARCH_DATABASE_URL",
                smoke_step="seed")
    elif action == "helix":
        if any(os.getenv(key) != "false" for key in ("VETO_HELIX_LIVE_DISPATCH_ALLOWED", "VETO_HELIX_RECOVERY_ENABLED")):
            raise RuntimeError("acceptance requires live dispatch and recovery disabled")
        if any(os.getenv(key) for key in ("VETO_CHARTS_PERPETUAL_WORKER_ORIGIN",
                                         "VETO_CHARTS_PERPETUAL_WORKER_TOKEN")):
            raise RuntimeError("acceptance cannot poll signed Futures execution")
        helix_preflight()
        run("helix_execution.spot", "helix_execution", HELIX, EXECUTION, "VETO_HELIX_EXECUTION_DATABASE_URL")
    else:
        raise ValueError("unknown acceptance command")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except (KeyError, IndexError, OSError, psycopg.Error, RuntimeError, ValueError) as error:
        print("acceptance_start_failed", type(error).__name__, file=sys.stderr)
        sys.exit(1)
