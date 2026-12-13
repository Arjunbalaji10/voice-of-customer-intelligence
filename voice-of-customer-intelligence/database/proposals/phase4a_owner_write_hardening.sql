-- REVIEW ONLY. NOT EXECUTED. No endpoint currently relies on these write grants.
-- Do not run until live schema/history and the transactional enqueue design are
-- reviewed. Applying this disables existing owner import/raw INSERT privileges.
begin;
set local lock_timeout = '5s';

-- Revoke table AND column grants: a table-level UPDATE revoke alone does not
-- cancel the foundation's column-level UPDATE grants.
revoke all privileges on table public.imports from authenticated;
revoke update (status, records_seen, records_inserted, duplicate_records,
    rejected_records, error_code, error_message, started_at, finished_at)
    on public.imports from authenticated;
grant select on table public.imports to authenticated;
revoke insert on table public.source_records from authenticated;

-- Retain RLS, owner SELECT and raw-record immutability. Do not substitute broad
-- worker DML. Owner request/cancel/retry and worker commits require separately
-- reviewed narrow procedures; none are falsely stubbed here.
commit;
