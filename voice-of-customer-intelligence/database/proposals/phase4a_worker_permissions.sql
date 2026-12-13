-- REVIEW ONLY. NOT A MIGRATION AND NOT EXECUTED.
-- Requires privileged role creation and a separately approved database change.
-- This is deliberately deny-by-default: no job/lease functions exist yet.
-- No password or LOGIN is provisioned. Confirm role/pooler feasibility first.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '15s';

create role voc_worker_local nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role voc_control_local nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role voc_stage_function_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;

-- Database name is discovered, not interpolated from an external request.
do $$
begin
  execute pg_catalog.format('grant connect on database %I to voc_worker_local, voc_control_local', current_database());
end;
$$;

-- REVOKE cannot cancel inherited PUBLIC grants. Refuse an unsafe baseline.
do $$
begin
  if has_schema_privilege('voc_worker_local', 'public', 'CREATE')
     or has_schema_privilege('voc_control_local', 'public', 'CREATE') then
    raise exception 'PUBLIC schema CREATE privileges require separate review before runtime roles can be provisioned';
  end if;
  if exists (
    select 1 from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','v','m','p')
      and (has_table_privilege('voc_worker_local', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
        or has_table_privilege('voc_control_local', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))
  ) then
    raise exception 'Inherited table privileges require separate review';
  end if;
end;
$$;

-- Intentionally NO USAGE/EXECUTE/table/sequence grants. Later reviewed schema
-- must provide voc_private job/scope/lease objects and exact-signature RPCs.
-- Grant only required schema USAGE plus per-function EXECUTE after proving:
-- session_user scope -> DB-derived tenant -> current lease/generation -> write.
-- Never grant authenticated/service_role/postgres membership or broad table DML.
-- Function owner must have only required privileges and explicit RLS policies;
-- SECURITY DEFINER bodies need empty search_path and qualified static SQL.
-- Managed-provider PUBLIC/default function rights need catalog review: existing
-- inherited function execution is NOT proven safe by the table checks above.
-- NOLOGIN remains mandatory until all such checks and procedure tests pass.
commit;
