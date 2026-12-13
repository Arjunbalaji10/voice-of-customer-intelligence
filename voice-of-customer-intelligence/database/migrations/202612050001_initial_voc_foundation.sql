-- REVIEW ONLY: not applied by repository setup.
-- Target: a Supabase PostgreSQL project with auth.users, auth.uid(),
-- and the standard anon/authenticated roles. Run once, as postgres,
-- only after review. No credentials, seed records, or extensions are included.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.workspaces (
    id uuid primary key default gen_random_uuid(),
    owner_user_id uuid not null default auth.uid()
        references auth.users (id) on delete restrict,
    name text not null check (char_length(btrim(name)) between 1 and 200),
    description text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.projects (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references public.workspaces (id) on delete restrict,
    name text not null check (char_length(btrim(name)) between 1 and 200),
    description text,
    status text not null default 'active' check (status in ('active', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.data_sources (
    id uuid primary key default gen_random_uuid(),
    project_id uuid not null references public.projects (id) on delete restrict,
    source_type text not null
        check (source_type in ('csv', 'youtube', 'instagram', 'x', 'other_api')),
    -- Stable, adapter-defined namespace, NOT a display name or access token.
    source_identity text not null
        check (source_identity = btrim(source_identity)
               and char_length(source_identity) between 1 and 512),
    name text not null check (char_length(btrim(name)) between 1 and 200),
    description text,
    source_url text check (source_url is null or btrim(source_url) <> ''),
    status text not null default 'active' check (status in ('active', 'disabled')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint data_sources_identity_key unique (project_id, source_type, source_identity)
);

create table public.imports (
    id uuid primary key default gen_random_uuid(),
    data_source_id uuid not null references public.data_sources (id) on delete restrict,
    import_method text not null check (import_method in ('csv', 'api')),
    idempotency_key text
        check (idempotency_key is null or
               (idempotency_key = btrim(idempotency_key)
                and char_length(idempotency_key) between 1 and 200)),
    file_name text check (file_name is null or btrim(file_name) <> ''),
    file_sha256 text check (file_sha256 is null or file_sha256 ~ '^[0-9a-f]{64}$'),
    status text not null default 'queued'
        check (status in ('queued', 'running', 'succeeded', 'partially_succeeded', 'failed', 'cancelled')),
    records_seen integer not null default 0 check (records_seen >= 0),
    records_inserted integer not null default 0 check (records_inserted >= 0),
    duplicate_records integer not null default 0 check (duplicate_records >= 0),
    rejected_records integer not null default 0 check (rejected_records >= 0),
    error_code text check (error_code is null or char_length(error_code) between 1 and 100),
    error_message text check (error_message is null or char_length(error_message) between 1 and 2000),
    started_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    -- Required as the referenced key for source_records' source-matching FK.
    constraint imports_id_source_key unique (id, data_source_id),
    constraint imports_file_fields_check check (
        (import_method = 'csv' and file_name is not null and file_sha256 is not null)
        or (import_method = 'api' and file_name is null and file_sha256 is null)
    ),
    constraint imports_counts_check check (
        records_inserted::bigint + duplicate_records + rejected_records <= records_seen
    ),
    constraint imports_status_timestamps_check check (
        (status = 'queued' and started_at is null and finished_at is null)
        or (status = 'running' and started_at is not null and finished_at is null)
        or (status in ('succeeded', 'partially_succeeded')
            and started_at is not null and finished_at is not null)
        or (status in ('failed', 'cancelled') and finished_at is not null)
    ),
    constraint imports_time_order_check check (
        (started_at is null or started_at >= created_at)
        and (finished_at is null or finished_at >= created_at)
        and (started_at is null or finished_at is null or finished_at >= started_at)
    ),
    constraint imports_success_counts_check check (
        status not in ('succeeded', 'partially_succeeded')
        or (records_inserted::bigint + duplicate_records + rejected_records = records_seen
            and ((status = 'succeeded' and rejected_records = 0)
                 or (status = 'partially_succeeded' and rejected_records > 0
                     and records_inserted::bigint + duplicate_records > 0)))
    )
);

create table public.source_records (
    id uuid primary key default gen_random_uuid(),
    data_source_id uuid not null references public.data_sources (id) on delete restrict,
    first_import_id uuid not null,
    external_record_id text
        check (external_record_id is null or
               (external_record_id = btrim(external_record_id)
                and char_length(external_record_id) between 1 and 512)),
    -- Adapter-supplied SHA-256 of a stable locator when no external ID exists.
    -- CSV: SHA256(UTF8('csv:v1:' + file_sha256 + ':' + logical_row_number)).
    fallback_record_key text
        check (fallback_record_key is null or fallback_record_key ~ '^[0-9a-f]{64}$'),
    source_row_number bigint check (source_row_number is null or source_row_number > 0),
    original_text text not null check (btrim(original_text) <> ''),
    source_url text check (source_url is null or btrim(source_url) <> ''),
    source_created_at timestamptz,
    collected_at timestamptz not null,
    language_code text
        check (language_code is null or language_code ~ '^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$'),
    rating_value numeric(8,3),
    rating_scale_min numeric(8,3),
    rating_scale_max numeric(8,3),
    created_at timestamptz not null default now(),
    constraint source_records_import_source_fk
        foreign key (first_import_id, data_source_id)
        references public.imports (id, data_source_id) on delete restrict,
    constraint source_records_identity_check check (
        (external_record_id is not null and fallback_record_key is null)
        or (external_record_id is null and fallback_record_key is not null)
    ),
    constraint source_records_rating_check check (
        (rating_value is null and rating_scale_min is null and rating_scale_max is null)
        or (rating_value is not null and rating_scale_min is not null and rating_scale_max is not null
            and rating_value <> 'NaN'::numeric
            and rating_scale_min <> 'NaN'::numeric and rating_scale_max <> 'NaN'::numeric
            and rating_scale_min < rating_scale_max
            and rating_value between rating_scale_min and rating_scale_max)
    )
);

-- Ownership checks, child lookups, import histories, and chronological feeds.
create index workspaces_owner_idx on public.workspaces (owner_user_id);
create index projects_workspace_idx on public.projects (workspace_id);
-- The data_sources unique key already indexes project_id as its leading column.
create index imports_source_created_idx on public.imports (data_source_id, created_at desc);
create unique index imports_idempotency_key_idx
    on public.imports (data_source_id, idempotency_key) where idempotency_key is not null;
create index source_records_import_source_idx
    on public.source_records (first_import_id, data_source_id);
create index source_records_source_collected_idx
    on public.source_records (data_source_id, collected_at desc, id);
create unique index source_records_external_id_idx
    on public.source_records (data_source_id, external_record_id)
    where external_record_id is not null;
create unique index source_records_fallback_key_idx
    on public.source_records (data_source_id, fallback_record_key)
    where external_record_id is null;

-- Ordinary invoker trigger: no SECURITY DEFINER helper or exposed admin RPC.
create function public.voc_set_updated_at()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
    new.updated_at := pg_catalog.statement_timestamp();
    return new;
end;
$$;
revoke all on function public.voc_set_updated_at() from public, anon, authenticated;

create trigger workspaces_set_updated_at before update on public.workspaces
    for each row execute function public.voc_set_updated_at();
create trigger projects_set_updated_at before update on public.projects
    for each row execute function public.voc_set_updated_at();
create trigger data_sources_set_updated_at before update on public.data_sources
    for each row execute function public.voc_set_updated_at();
create trigger imports_set_updated_at before update on public.imports
    for each row execute function public.voc_set_updated_at();

alter table public.workspaces enable row level security;
alter table public.projects enable row level security;
alter table public.data_sources enable row level security;
alter table public.imports enable row level security;
alter table public.source_records enable row level security;

-- Replace Supabase's possible default grants with explicit least privileges.
revoke all on table public.workspaces, public.projects, public.data_sources,
    public.imports, public.source_records from public, anon, authenticated;
grant select, insert on table public.workspaces, public.projects, public.data_sources,
    public.imports, public.source_records to authenticated;
grant delete on table public.workspaces, public.projects, public.data_sources to authenticated;
grant update (name, description) on public.workspaces to authenticated;
grant update (name, description, status) on public.projects to authenticated;
grant update (name, description, source_url, status) on public.data_sources to authenticated;
grant update (status, records_seen, records_inserted, duplicate_records, rejected_records,
    error_code, error_message, started_at, finished_at) on public.imports to authenticated;

create policy workspaces_owner_select on public.workspaces for select to authenticated
    using (owner_user_id = (select auth.uid()));
create policy workspaces_owner_insert on public.workspaces for insert to authenticated
    with check (owner_user_id = (select auth.uid()));
create policy workspaces_owner_update on public.workspaces for update to authenticated
    using (owner_user_id = (select auth.uid()))
    with check (owner_user_id = (select auth.uid()));
create policy workspaces_owner_delete on public.workspaces for delete to authenticated
    using (owner_user_id = (select auth.uid()));

-- Parent SELECTs are themselves RLS-filtered; this is an acyclic owner chain.
create policy projects_owner_select on public.projects for select to authenticated
    using (exists (select 1 from public.workspaces w where w.id = workspace_id));
create policy projects_owner_insert on public.projects for insert to authenticated
    with check (exists (select 1 from public.workspaces w where w.id = workspace_id));
create policy projects_owner_update on public.projects for update to authenticated
    using (exists (select 1 from public.workspaces w where w.id = workspace_id))
    with check (exists (select 1 from public.workspaces w where w.id = workspace_id));
create policy projects_owner_delete on public.projects for delete to authenticated
    using (exists (select 1 from public.workspaces w where w.id = workspace_id));

create policy data_sources_owner_select on public.data_sources for select to authenticated
    using (exists (select 1 from public.projects p where p.id = project_id));
create policy data_sources_owner_insert on public.data_sources for insert to authenticated
    with check (exists (select 1 from public.projects p where p.id = project_id));
create policy data_sources_owner_update on public.data_sources for update to authenticated
    using (exists (select 1 from public.projects p where p.id = project_id))
    with check (exists (select 1 from public.projects p where p.id = project_id));
create policy data_sources_owner_delete on public.data_sources for delete to authenticated
    using (exists (select 1 from public.projects p where p.id = project_id));

create policy imports_owner_select on public.imports for select to authenticated
    using (exists (select 1 from public.data_sources s where s.id = data_source_id));
create policy imports_owner_insert on public.imports for insert to authenticated
    with check (exists (select 1 from public.data_sources s where s.id = data_source_id));
create policy imports_owner_update on public.imports for update to authenticated
    using (exists (select 1 from public.data_sources s where s.id = data_source_id))
    with check (exists (select 1 from public.data_sources s where s.id = data_source_id));

create policy source_records_owner_select on public.source_records for select to authenticated
    using (exists (select 1 from public.data_sources s where s.id = data_source_id));
create policy source_records_owner_insert on public.source_records for insert to authenticated
    with check (exists (select 1 from public.data_sources s where s.id = data_source_id));

comment on table public.workspaces is 'Business or research tenant; one Supabase Auth owner initially.';
comment on table public.projects is 'Research initiative within a workspace.';
comment on table public.data_sources is 'Stable project-scoped source identity, reused across imports; no credentials.';
comment on table public.imports is 'CSV/API collection attempt and outcome counters; not AI processing status.';
comment on table public.source_records is 'First-seen raw feedback; append-only for authenticated clients.';
comment on column public.source_records.original_text is 'Unmodified source text, never replaced with cleaned or AI-generated text.';
comment on column public.source_records.first_import_id is 'First successful insertion provenance; later duplicate occurrences are not stored in this foundation.';
comment on column public.source_records.fallback_record_key is 'Versioned stable-locator SHA-256, required only when external_record_id is absent; not a hash of review text alone.';

commit;
