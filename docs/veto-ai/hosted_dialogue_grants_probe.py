"""Read-only catalogue audit of the actual dialogue runtime role. No row access."""

INSERT = frozenset(('actor', 'conversation_id', 'request_id', 'ordinal',
                    'symbol', 'locale', 'question', 'include_previous'))
UPDATE = frozenset(('state', 'reply'))
READ = INSERT | UPDATE | {'reservation_id', 'created_at'}


def inspect_grants(conn):
    table = conn.execute("""
        select has_table_privilege(current_user,c.oid,'DELETE'),
               has_table_privilege(current_user,c.oid,'TRUNCATE'),
               has_table_privilege(current_user,c.oid,'TRIGGER'),
               has_table_privilege(current_user,c.oid,'REFERENCES')
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='genesis' and c.relname='ai_dialogue_turns'
          and c.relkind='r'
    """).fetchone()
    if table is None:
        raise RuntimeError('DIALOGUE_TABLE_MISSING')
    rows = conn.execute("""
        select a.attname::text,
               has_column_privilege(current_user,c.oid,a.attnum,'SELECT'),
               has_column_privilege(current_user,c.oid,a.attnum,'INSERT'),
               has_column_privilege(current_user,c.oid,a.attnum,'UPDATE'),
               has_column_privilege(current_user,c.oid,a.attnum,'REFERENCES')
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        join pg_attribute a on a.attrelid=c.oid
        where n.nspname='genesis' and c.relname='ai_dialogue_turns'
          and c.relkind='r' and a.attnum>0 and not a.attisdropped
        order by a.attnum
    """).fetchall()
    names = {r[0] for r in rows}
    if not READ <= names or len(names) != len(rows):
        raise RuntimeError('DIALOGUE_COLUMN_CONTRACT')
    read, insert, update, references = ({r[0] for r in rows if r[i]} for i in range(1, 5))
    delete, truncate, trigger, table_references = table
    missing = {'select': sorted(READ-read), 'insert': sorted(INSERT-insert),
               'update': sorted(UPDATE-update)}
    excess = {'insert': sorted(insert-INSERT), 'update': sorted(update-UPDATE),
              'references': sorted(references)}
    ok = (delete and not (truncate or trigger or table_references)
          and not any(missing.values()) and not any(excess.values()))
    return {'result': 'PASS' if ok else 'HOLD', 'column_count': len(names),
            'missing_required': missing, 'excess_write_or_reference': excess,
            'delete_allowed': delete, 'truncate_allowed': truncate,
            'trigger_allowed': trigger, 'table_references_allowed': table_references,
            'user_rows_read': 0, 'writes': 0,
            'scope': 'RUNTIME_ROLE_COLUMN_GRANTS_ONLY', 'commercial_release': 'HOLD'}
