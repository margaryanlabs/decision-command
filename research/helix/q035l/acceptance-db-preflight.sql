-- Run from an already authorized internal connection to the HELIX acceptance DB only.
-- Metadata only. Does not create, alter or read application records.
BEGIN READ ONLY;
SELECT current_database() AS database_name,
       current_setting('server_version') AS server_version,
       current_setting('transaction_read_only') AS read_only,
       clock_timestamp() AS server_clock;
SELECT n.nspname AS schema_name, count(*) AS table_count,
       count(*) FILTER (WHERE c.relrowsecurity) AS rls_enabled_count,
       count(*) FILTER (WHERE c.relforcerowsecurity) AS force_rls_count
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema')
AND n.nspname NOT LIKE 'pg_%'
GROUP BY n.nspname ORDER BY n.nspname;
SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity,
       has_table_privilege(c.oid,'INSERT') AS can_insert,
       has_table_privilege(c.oid,'UPDATE') AS can_update,
       has_table_privilege(c.oid,'DELETE') AS can_delete,
       has_table_privilege(c.oid,'TRUNCATE') AS can_truncate
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind IN ('r','p') AND n.nspname NOT LIKE 'pg_%'
AND n.nspname NOT IN ('information_schema')
AND (n.nspname ILIKE '%helix%' OR c.relname ILIKE '%helix%' OR c.relname ILIKE '%evidence%')
ORDER BY n.nspname,c.relname;
ROLLBACK;
