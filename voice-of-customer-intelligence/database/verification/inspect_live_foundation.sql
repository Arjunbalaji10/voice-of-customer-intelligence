-- READ ONLY. Operator may run in the intended Supabase SQL Editor and share
-- sanitized catalog results. No rows/customer feedback, DDL, DML or Auth writes.
-- SQL Editor admin results verify metadata, not actual tenant isolation.
begin transaction read only;
set local statement_timeout = '15s';

-- Tables and columns, including exact defaults/types/nullability.
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced,
       a.attname as column_name, pg_catalog.format_type(a.atttypid, a.atttypmod) as data_type,
       a.attnotnull as not_null, a.attidentity, a.attgenerated,
       pg_catalog.pg_get_expr(d.adbin, d.adrelid) as default_expression
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
left join pg_catalog.pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('workspaces','projects','data_sources','imports','source_records')
order by c.relname, a.attnum;

select c.relname as table_name, k.conname, k.contype, k.convalidated,
       pg_catalog.pg_get_constraintdef(k.oid) as definition
from pg_catalog.pg_constraint k
join pg_catalog.pg_class c on c.oid = k.conrelid
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('workspaces','projects','data_sources','imports','source_records')
order by c.relname, k.conname;

select tablename, indexname, indexdef from pg_catalog.pg_indexes
where schemaname = 'public'
  and tablename in ('workspaces','projects','data_sources','imports','source_records')
order by tablename, indexname;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_catalog.pg_policies
where (schemaname = 'public' and tablename in
  ('workspaces','projects','data_sources','imports','source_records'))
  or (schemaname = 'storage' and tablename in ('objects','buckets'))
order by schemaname, tablename, policyname;

select table_schema, table_name, grantee, privilege_type, is_grantable
from information_schema.table_privileges
where (table_schema = 'public' and table_name in
  ('workspaces','projects','data_sources','imports','source_records'))
  or (table_schema = 'storage' and table_name in ('objects','buckets'))
order by table_schema, table_name, grantee, privilege_type;

select table_schema, table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name in
  ('workspaces','projects','data_sources','imports','source_records')
order by table_name, grantee, column_name, privilege_type;

select c.relname as table_name, t.tgname, pg_catalog.pg_get_triggerdef(t.oid) as definition
from pg_catalog.pg_trigger t
join pg_catalog.pg_class c on c.oid = t.tgrelid
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not t.tgisinternal
  and c.relname in ('workspaces','projects','data_sources','imports','source_records')
order by c.relname, t.tgname;

select p.proname, p.prosecdef, p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'voc_set_updated_at';

-- Metadata only; bucket names may be private, so sanitize before sharing.
-- This does not enumerate objects or read uploaded files.
select id, name, public, file_size_limit, allowed_mime_types from storage.buckets order by id;
select extname, extversion from pg_catalog.pg_extension where extname in ('vector','pgcrypto');
commit;
