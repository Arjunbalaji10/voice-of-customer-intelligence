-- Optional READ-ONLY catalog checks, to run manually only after application.
-- No DDL, DML, review fixtures, credentials, or impersonated users.

-- Expect five rows, each with rls_enabled=true and status='present'.
with expected(table_name) as (
    values ('workspaces'), ('projects'), ('data_sources'), ('imports'), ('source_records')
)
select e.table_name,
       case when c.oid is null then 'MISSING' else 'present' end as status,
       c.relrowsecurity as rls_enabled
from expected e
left join pg_catalog.pg_namespace n on n.nspname = 'public'
left join pg_catalog.pg_class c on c.relnamespace = n.oid
    and c.relname = e.table_name and c.relkind = 'r'
order by e.table_name;

-- Expect 17 policies: 4 + 4 + 4 + 3 + 2 respectively.
select tablename, policyname, roles, cmd, qual, with_check
from pg_catalog.pg_policies
where schemaname = 'public'
  and tablename in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records')
order by tablename, cmd;

-- Expect six FK rows. Review source_records_import_source_fk's paired columns.
select c.relname as table_name, k.conname, pg_catalog.pg_get_constraintdef(k.oid) as definition
from pg_catalog.pg_constraint k
join pg_catalog.pg_class c on c.oid = k.conrelid
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and k.contype = 'f'
  and c.relname in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records')
order by c.relname, k.conname;

-- Inspect partial unique predicates and FK/query indexes.
-- Expect 15 indexes total: 5 PKs, 2 UNIQUE constraints, 8 explicit indexes.
select tablename, indexname, indexdef
from pg_catalog.pg_indexes
where schemaname = 'public'
  and tablename in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records')
order by tablename, indexname;

-- Expect four non-internal BEFORE UPDATE triggers.
select c.relname as table_name, t.tgname, pg_catalog.pg_get_triggerdef(t.oid) as definition
from pg_catalog.pg_trigger t
join pg_catalog.pg_class c on c.oid = t.tgrelid
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and not t.tgisinternal
  and c.relname in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records')
order by c.relname;

-- Expect all anon flags=false. Authenticated SELECT/INSERT=true on all five.
-- Table-wide UPDATE=false everywhere (updates use restricted column grants).
-- Authenticated DELETE=true only on workspaces/projects/data_sources.
select t.table_name,
       has_table_privilege('anon', format('public.%I', t.table_name), 'SELECT') as anon_select,
       has_table_privilege('anon', format('public.%I', t.table_name), 'INSERT') as anon_insert,
       has_any_column_privilege('anon', format('public.%I', t.table_name), 'UPDATE') as anon_any_update,
       has_table_privilege('anon', format('public.%I', t.table_name), 'DELETE') as anon_delete,
       has_table_privilege('authenticated', format('public.%I', t.table_name), 'SELECT') as auth_select,
       has_table_privilege('authenticated', format('public.%I', t.table_name), 'INSERT') as auth_insert,
       has_table_privilege('authenticated', format('public.%I', t.table_name), 'UPDATE') as auth_table_update,
       has_table_privilege('authenticated', format('public.%I', t.table_name), 'DELETE') as auth_delete
from (values ('workspaces'), ('projects'), ('data_sources'), ('imports'), ('source_records')) t(table_name)
order by t.table_name;

-- No mutable identity/ownership/parent columns or source_records columns should appear.
select table_name, column_name
from information_schema.column_privileges
where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'UPDATE'
  and table_name in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records')
order by table_name, column_name;

-- Expect one invoker function, fixed empty search_path, no client EXECUTE.
select p.proname, p.prosecdef as security_definer, p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_execute
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'voc_set_updated_at';
