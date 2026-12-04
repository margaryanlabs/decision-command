from contextlib import contextmanager
import os

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

SCHEMA = "genesis"


def connect():
    return psycopg.connect(os.environ["VETO_RESEARCH_DATABASE_URL"], row_factory=dict_row, connect_timeout=8,
                           options="-c statement_timeout=10000 -c idle_in_transaction_session_timeout=15000")


@contextmanager
def session(actor=None, connect_db=connect):
    with connect_db() as conn:
        if actor is not None:
            conn.execute("select set_config('genesis.actor',%s,true)", (str(actor),))
        yield conn


def quota(conn, actor, action, limit):
    return conn.execute("""
        insert into genesis.service_limits(actor,action,day,used)
        values (%s,%s,(now() at time zone 'UTC')::date,1)
        on conflict(actor,action,day) do update set used=genesis.service_limits.used+1
        where genesis.service_limits.used < %s
        returning used
    """, (actor, action, limit)).fetchone() is not None


def request_job(conn, actor, dataset, kind, request_key, specification, version):
    # Keep duplicates idempotent even if a repeated request arrives at quota.
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (str(actor),))
    current = conn.execute("select id,status,dataset_id,kind,specification from genesis.research_jobs where actor=%s and request_key=%s",
                           (actor, request_key)).fetchone()
    if current:
        if (current["dataset_id"], current["kind"], current["specification"]) != (dataset, kind, specification):
            raise ValueError("idempotency key was issued for a different request")
        return current
    if not conn.execute("select 1 from genesis.datasets where id=%s", (dataset,)).fetchone():
        raise ValueError("unknown dataset")
    if not quota(conn, actor, "research", 8):
        raise OverflowError("research quota exhausted")
    return conn.execute("""
        insert into genesis.research_jobs(actor,dataset_id,kind,request_key,specification,protocol_version)
        values (%s,%s,%s,%s,%s,%s) returning id,status,dataset_id,kind,specification
    """, (actor, dataset, kind, request_key, Jsonb(specification), version)).fetchone()


def claim(conn):
    conn.execute("""
        update genesis.research_jobs set status='failed',lease=null,lease_expires_at=null,
        failure_code='ATTEMPTS_EXHAUSTED',completed_at=clock_timestamp()
        where status='running' and lease_expires_at<=clock_timestamp() and attempts=3
    """)
    return conn.execute("""
        with next_job as (
          select id from genesis.research_jobs where
          (status='queued' or (status='running' and lease_expires_at<=clock_timestamp()))
          and attempts<3 order by created_at for update skip locked limit 1
        )
        update genesis.research_jobs j set status='running', lease=gen_random_uuid(),
          lease_expires_at=clock_timestamp()+interval '10 minutes', attempts=attempts+1
        from next_job n where n.id=j.id
        returning j.*
    """).fetchone()


def finish(conn, job, *, evidence=None, failure=None, model=None):
    row = conn.execute("""
        update genesis.research_jobs set status=%s,lease=null,lease_expires_at=null,evidence=%s,
          failure_code=%s,completed_at=clock_timestamp()
        where id=%s and status='running' and lease=%s and lease_expires_at>clock_timestamp()
        returning id
    """, ("failed" if failure else "complete", Jsonb(evidence) if evidence else None,
          failure, job["id"], job["lease"])).fetchone()
    if row and model:
        conn.execute("""
            insert into genesis.models(id,research_job,actor,trained_until_ms,artifact,evaluation)
            values (%s,%s,%s,%s,%s,%s)
        """, (model["id"], job["id"], job["actor"], model["trained_until_ms"],
              model["artifact"], Jsonb(model["evaluation"])))
    return row is not None
