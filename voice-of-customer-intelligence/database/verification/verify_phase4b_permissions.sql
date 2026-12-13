-- Read-only catalog checks for an isolated deployment after separate approval.
-- Missing roles/schema are expected before provisioning.
begin transaction read only;
set local statement_timeout = '15s';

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
commit;
