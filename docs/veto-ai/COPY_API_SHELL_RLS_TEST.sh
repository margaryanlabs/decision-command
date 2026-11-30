python - <<'VETO_RLS_QA'
import os
from uuid import uuid4
import psycopg

def require(ok, code):
    if not ok:
        raise ValueError(code)

def main():
    a,b,conversation,request,other = [uuid4() for _ in range(5)]
    with psycopg.connect(host=os.environ["VETO_ACCEPT_DB_HOST"], port=5432,
        dbname="veto_genesis_accept", user="veto_genesis_api_login",
        password=os.environ["VETO_ACCEPT_API_PASSWORD"], sslmode="require",
        connect_timeout=5) as c:
        try:
            c.execute("set local statement_timeout='8s'")
            c.execute("set local lock_timeout='3s'")
            identity=c.execute("""select current_database(),current_user,
                pg_has_role(current_user,'veto_research_api','USAGE'),
                rolsuper or rolcreatedb or rolcreaterole or rolbypassrls
                from pg_roles where rolname=current_user""").fetchone()
            require(identity==("veto_genesis_accept","veto_genesis_api_login",True,False),"WRONG_ROLE")
            def actor(value):
                c.execute("select set_config('genesis.actor',%s,true)",(str(value),))
            def visible():
                return c.execute("select actor,symbol from genesis.ai_dialogue_turns where conversation_id=%s",(conversation,)).fetchall()
            def add(owner,symbol,rid=request):
                return c.execute("""insert into genesis.ai_dialogue_turns
                    (actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
                    values(%s,%s,%s,1,%s,'en','QA synthetic market question',false)
                    returning reservation_id""",(owner,conversation,rid,symbol)).fetchone()[0]
            def denied(error,fn):
                try:
                    with c.transaction():
                        fn()
                except error:
                    return
                raise ValueError("EXPECTED_REJECTION_MISSING")
            actor(a)
            require(not visible(),"FIXTURE_COLLISION")
            old=add(a,"BTCUSDT")
            require(visible()==[(a,"BTCUSDT")],"OWNER_A_READ")
            denied(psycopg.errors.InsufficientPrivilege,lambda:add(b,"ETHUSDT",other))
            denied(psycopg.errors.UniqueViolation,lambda:add(a,"BTCUSDT",other))
            denied(psycopg.errors.InsufficientPrivilege,lambda:c.execute("update genesis.ai_dialogue_turns set question='changed' where actor=%s and conversation_id=%s",(a,conversation)))
            print("OWNER A / INSERT BOUNDARY PASS")
            actor(b)
            require(not visible(),"CROSS_ACTOR_READ")
            require(c.execute("update genesis.ai_dialogue_turns set state='failed' where actor=%s and conversation_id=%s",(a,conversation)).rowcount==0,"CROSS_ACTOR_UPDATE")
            require(c.execute("delete from genesis.ai_dialogue_turns where actor=%s and conversation_id=%s",(a,conversation)).rowcount==0,"CROSS_ACTOR_DELETE")
            add(b,"ETHUSDT")
            require(visible()==[(b,"ETHUSDT")],"OWNER_B_READ")
            print("TWO ACTOR READ / WRITE ISOLATION PASS")
            actor(a)
            require(visible()==[(a,"BTCUSDT")],"OWNER_A_ISOLATION")
            require(c.execute("delete from genesis.ai_dialogue_turns where actor=%s and conversation_id=%s",(a,conversation)).rowcount==1,"OWN_DELETE")
            new=add(a,"BTCUSDT")
            require(old!=new,"RESERVATION_REUSED")
            require(c.execute("update genesis.ai_dialogue_turns set state='failed' where actor=%s and conversation_id=%s and reservation_id=%s",(a,conversation,old)).rowcount==0,"STALE_RESERVATION")
            denied(psycopg.errors.CheckViolation,lambda:c.execute("update genesis.ai_dialogue_turns set state='complete',reply=null where actor=%s and conversation_id=%s and reservation_id=%s",(a,conversation,new)))
            require(c.execute("""update genesis.ai_dialogue_turns set state='complete',reply='{"fixture":true}'::jsonb
                where actor=%s and conversation_id=%s and reservation_id=%s""",(a,conversation,new)).rowcount==1,"FINALIZE")
            require(c.execute("update genesis.ai_dialogue_turns set state='failed',reply=null where actor=%s and conversation_id=%s and reservation_id=%s",(a,conversation,new)).rowcount==0,"TERMINAL_MUTATION")
            actor("")
            require(not visible(),"UNSCOPED_READ")
            print("RESERVATION / TERMINAL / UNSCOPED ACCESS PASS")
            grants=c.execute("""select
              has_any_column_privilege('veto_genesis_research_login','genesis.ai_dialogue_turns','SELECT'),
              has_any_column_privilege('veto_genesis_research_login','genesis.ai_dialogue_turns','INSERT'),
              has_any_column_privilege('veto_genesis_research_login','genesis.ai_dialogue_turns','UPDATE'),
              has_table_privilege('veto_genesis_research_login','genesis.ai_dialogue_turns','DELETE')""").fetchone()
            require(grants==(False,False,False,False),"WORKER_GRANT_LEAK")
            print("WORKER PRIVILEGE CATALOG PASS")
        finally:
            c.rollback()
        c.execute("set transaction read only")
        for who in (a,b):
            actor(who)
            require(not visible(),"ROLLBACK_FIXTURE_REMAINS")
        print("TWO ACTOR RLS PASS; ROLLBACK VERIFIED")
try:
    main()
except Exception as e:
    print("HOLD:",type(e).__name__,getattr(e,"sqlstate",None) or (e.args[0] if isinstance(e,ValueError) and e.args else ""))
    raise SystemExit(1)
VETO_RLS_QA
