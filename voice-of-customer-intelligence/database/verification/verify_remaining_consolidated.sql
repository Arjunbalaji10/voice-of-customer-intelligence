-- Consolidated READ-ONLY remaining verification; no migration, DDL or DML.
-- Operator reports: connectivity verified, pgcrypto 1.3 installed, five tables
-- with RLS and 17 owner policies present. Reconcile details/effective privileges.
-- Catalogs do not prove live Auth, tenant isolation, worker or Storage behavior.
-- Sanitize bucket names and any private policy literals before sharing.
begin transaction read only;
set local statement_timeout = '15s';
-- Source: inspect_live_foundation.sql
-- READ ONLY. Operator may run in the intended Supabase SQL Editor and share
-- sanitized catalog results. No rows/customer feedback, DDL, DML or Auth writes.
-- SQL Editor admin results verify metadata, not actual tenant isolation.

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

-- Source: verify_phase4b_permissions.sql
-- Read-only catalog checks for an isolated deployment after separate approval.
-- Missing roles/schema are expected before provisioning.

select rolname, rolcanlogin, rolinherit, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
from pg_catalog.pg_roles
where rolname in ('anon', 'authenticated', 'voc_worker_local', 'voc_control_local', 'voc_stage_function_owner');

select member_role.rolname as member_role, granted_role.rolname as granted_role
from pg_catalog.pg_auth_members m
join pg_catalog.pg_roles member_role on member_role.oid = m.member
join pg_catalog.pg_roles granted_role on granted_role.oid = m.roleid
where member_role.rolname in ('voc_worker_local', 'voc_control_local', 'voc_stage_function_owner');

-- Expect zero runtime access to private tables in the schema-only stage.
select r.rolname, c.relname, c.relrowsecurity,
       has_schema_privilege(r.oid, n.oid, 'USAGE') as schema_usage,
       has_any_column_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES') as column_access,
       has_table_privilege(r.oid, c.oid, 'DELETE,TRUNCATE,TRIGGER') as other_table_access
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
cross join pg_catalog.pg_roles r
where n.nspname = 'voc_private' and c.relkind = 'r'
  and r.rolname in ('anon', 'authenticated', 'voc_worker_local', 'voc_control_local')
order by c.relname, r.rolname;

-- Include column-level grants. Authenticated writes should be gone only after
-- the later activation migration replaces them with reviewed procedures.
select r.rolname, c.relname,
       has_any_column_privilege(r.oid, c.oid, 'SELECT') as can_read,
       has_any_column_privilege(r.oid, c.oid, 'INSERT') as can_insert,
       has_any_column_privilege(r.oid, c.oid, 'UPDATE') as can_update,
       has_table_privilege(r.oid, c.oid, 'DELETE') as can_delete
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
cross join pg_catalog.pg_roles r
where n.nspname = 'public' and c.relname in ('imports', 'source_records')
  and r.rolname in ('anon', 'authenticated', 'voc_worker_local', 'voc_control_local')
order by c.relname, r.rolname;

-- Investigate inherited EXECUTE, especially SECURITY DEFINER. Compare the
-- private procedure list to the exact allowlist once activation is reviewed.
select r.rolname, n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef, p.proconfig, has_schema_privilege(r.oid, n.oid, 'USAGE') as schema_usage,
       has_function_privilege(r.oid, p.oid, 'EXECUTE') as can_execute
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
cross join pg_catalog.pg_roles r
where r.rolname in ('anon', 'authenticated', 'voc_worker_local', 'voc_control_local')
  and (n.nspname = 'voc_private' or (n.nspname in ('public', 'storage', 'auth') and p.prosecdef))
order by n.nspname, p.proname, arguments, r.rolname;
-- Explicit RLS/policy inventory and schema privileges for all relevant roles.
select c.relname, c.relrowsecurity, c.relforcerowsecurity, count(p.oid) as policy_count
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid=c.relnamespace
left join pg_catalog.pg_policy p on p.polrelid=c.oid
where n.nspname='public' and c.relname in ('workspaces','projects','data_sources','imports','source_records')
group by c.relname,c.relrowsecurity,c.relforcerowsecurity order by c.relname;
select r.rolname,n.nspname,
 has_schema_privilege(r.oid,n.oid,'USAGE') as usage,
 has_schema_privilege(r.oid,n.oid,'CREATE') as create_objects
from pg_catalog.pg_roles r cross join pg_catalog.pg_namespace n
where r.rolname in ('anon','authenticated','voc_worker_local','voc_control_local')
 and n.nspname in ('public','storage','voc_private') order by r.rolname,n.nspname;
commit;
