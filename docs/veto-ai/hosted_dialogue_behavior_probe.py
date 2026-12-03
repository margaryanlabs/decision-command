"""Rollback-only RLS behavior probe with two random synthetic actors, no real login."""
from uuid import uuid4


ALLOWED_DEFAULTS = {None, "'pending'::text", 'gen_random_uuid()', 'now()',
                    'CURRENT_TIMESTAMP', 'clock_timestamp()', 'NULL::jsonb', 'false'}


def require(ok, code):
    if not ok:
        raise RuntimeError(code)


def probe(conn, expected_db, login):
    require(not conn.autocommit, 'AUTOCOMMIT_FORBIDDEN')
    try:
        conn.execute('SET TRANSACTION READ WRITE')
        conn.execute("SET LOCAL statement_timeout = '3s'")
        conn.execute("SET LOCAL lock_timeout = '1s'")
        row = conn.execute("""
            select current_database(), current_user, row_security_active(c.oid),
                   c.relforcerowsecurity, pg_has_role(current_user,c.relowner,'MEMBER'),
                   exists(select 1 from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),
                   exists(select 1 from pg_rewrite r where r.ev_class=c.oid)
            from pg_class c join pg_namespace n on n.oid=c.relnamespace
            where n.nspname='genesis' and c.relname='ai_dialogue_turns' and c.relkind='r'
        """).fetchone()
        require(row == (expected_db,login,True,True,False,False,False), 'BEHAVIOR_SCHEMA_GUARD')
        defaults = conn.execute("""
            select a.attname::text, a.attidentity::text, a.attgenerated::text,
                   pg_get_expr(d.adbin,d.adrelid)
            from pg_attribute a join pg_class c on c.oid=a.attrelid
            join pg_namespace n on n.oid=c.relnamespace
            left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
            where n.nspname='genesis' and c.relname='ai_dialogue_turns'
              and a.attnum>0 and not a.attisdropped
        """).fetchall()
        require(len(defaults)==12 and all(not identity and not generated and default in ALLOWED_DEFAULTS
                for _,identity,generated,default in defaults), 'BEHAVIOR_DEFAULT_GUARD')
        a,b,conversation,request = (uuid4() for _ in range(4))
        key = (conversation,request)
        def actor(value):
            conn.execute("select set_config('genesis.actor',%s,true)",(str(value),))
        def visible():
            return conn.execute('select state from genesis.ai_dialogue_turns where conversation_id=%s and request_id=%s',key).fetchall()
        def insert(owner):
            return conn.execute("""insert into genesis.ai_dialogue_turns
                (actor,conversation_id,request_id,ordinal,symbol,locale,question,include_previous)
                values(%s,%s,%s,1,'BTCUSDT','en','Synthetic RLS test',false)
                returning reservation_id""",(owner,*key)).fetchone()
        def finish():
            return conn.execute("update genesis.ai_dialogue_turns set state='failed' where conversation_id=%s and request_id=%s returning request_id",key).fetchall()
        def remove():
            return conn.execute('delete from genesis.ai_dialogue_turns where conversation_id=%s and request_id=%s returning request_id',key).fetchall()
        actor(a)
        require(visible()==[], 'SYNTHETIC_KEY_COLLISION')
        require(insert(a) is not None and visible()==[('pending',)], 'OWNER_INSERT_READ')
        actor(b)
        require(visible()==[], 'CROSS_ACTOR_READ')
        require(finish()==[], 'CROSS_ACTOR_UPDATE')
        require(remove()==[], 'CROSS_ACTOR_DELETE')
        try:
            with conn.transaction():
                insert(a)
        except Exception as exc:
            require(getattr(exc,'sqlstate',None)=='42501', 'CROSS_ACTOR_INSERT_UNEXPECTED')
        else:
            raise RuntimeError('CROSS_ACTOR_INSERT_ALLOWED')
        actor('')
        require(visible()==[], 'MISSING_ACTOR_READ')
        actor(a)
        require(visible()==[('pending',)], 'OWNER_PENDING_PRESERVED')
        require(finish()==[(request,)] and visible()==[('failed',)], 'OWNER_FINISH')
        require(finish()==[], 'COMPLETED_TURN_UPDATE')
        require(remove()==[(request,)] and visible()==[], 'OWNER_DELETE')
        return {'result':'PASS','synthetic_actors':2,'cross_actor_read_update_delete_insert_denied':True,
                'missing_actor_read_denied':True,'owner_lifecycle':True,'terminal_update_denied':True,
                'real_account_acceptance':'NOT_RUN','commercial_release':'HOLD'}
    finally:
        # Never use a connection context manager that could commit the fixture.
        conn.rollback()
