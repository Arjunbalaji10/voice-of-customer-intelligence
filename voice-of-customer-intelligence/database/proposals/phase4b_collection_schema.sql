-- Phase 4B schema migration candidate for separate approval.
-- Prerequisite: reconcile the live catalog against the initial foundation.
-- This draft stages private objects only. Application entry points and roles
-- remain disabled pending reviewed procedures and isolated verification.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create schema voc_private;
revoke all on schema voc_private from public, anon, authenticated;

create table voc_private.collection_runs (
    id uuid primary key default gen_random_uuid(),
    import_id uuid not null references public.imports (id),
    retry_of uuid,
    contract_version text not null check (contract_version = '1'),
    accepted_at timestamptz not null default now(),
    deletion_pending boolean not null default false,
    unique (id, import_id),
    foreign key (retry_of, import_id) references voc_private.collection_runs (id, import_id),
    check (retry_of is distinct from id)
);
create unique index collection_runs_initial_idx on voc_private.collection_runs (import_id) where retry_of is null;

create table voc_private.upload_manifests (
    run_id uuid primary key references voc_private.collection_runs (id),
    bucket_id text not null check (length(bucket_id) between 1 and 100),
    object_key text not null check (object_key ~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.csv$'),
    byte_length integer not null check (byte_length between 1 and 5242880),
    file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
    expires_at timestamptz not null,
    unique (bucket_id, object_key)
);

create table voc_private.collection_stages (
    run_id uuid not null references voc_private.collection_runs (id),
    stage text not null check (stage in ('ingest', 'normalize')),
    state text not null default 'queued'
        check (state in ('queued', 'running', 'retry_wait', 'succeeded', 'failed', 'cancelled')),
    attempt smallint not null default 0 check (attempt between 0 and 3),
    not_before timestamptz not null default now(),
    deadline_at timestamptz,
    generation bigint not null default 0 check (generation >= 0),
    leased_by name,
    lease_token_hash text check (lease_token_hash ~ '^[0-9a-f]{64}$'),
    lease_until timestamptz,
    error_code text check (error_code ~ '^[A-Z][A-Z0-9_]{0,63}$'),
    primary key (run_id, stage),
    check (
        (state = 'running' and attempt > 0 and generation > 0 and deadline_at is not null
            and leased_by is not null and lease_token_hash is not null and lease_until is not null
            and lease_until <= deadline_at)
        or (state <> 'running' and leased_by is null and lease_token_hash is null and lease_until is null)
    )
);
create index collection_stages_dispatch_idx on voc_private.collection_stages (not_before, run_id)
    where state in ('queued', 'retry_wait');
create index collection_stages_lease_idx on voc_private.collection_stages (lease_until)
    where state = 'running';

create table voc_private.dispatch_events (
    event_id uuid primary key,
    run_id uuid not null,
    stage text not null,
    attempt smallint not null check (attempt between 1 and 3),
    created_at timestamptz not null default now(),
    delivered_at timestamptz,
    foreign key (run_id, stage) references voc_private.collection_stages (run_id, stage),
    unique (run_id, stage, attempt)
);
create index dispatch_events_pending_idx on voc_private.dispatch_events (created_at) where delivered_at is null;

create table voc_private.worker_scopes (
    login_name name not null,
    workspace_id uuid not null references public.workspaces (id),
    stage text not null check (stage in ('ingest', 'normalize')),
    active boolean not null default true,
    primary key (login_name, workspace_id, stage)
);

create table voc_private.collection_row_outcomes (
    import_id uuid not null references public.imports (id),
    logical_row_number integer not null check (logical_row_number between 1 and 10000),
    outcome text not null check (outcome in ('inserted', 'duplicate', 'rejected')),
    error_code text check (error_code ~ '^[A-Z][A-Z0-9_]{0,63}$'),
    primary key (import_id, logical_row_number),
    check (outcome <> 'rejected' or error_code is not null)
);

create table voc_private.normalized_records (
    source_record_id uuid not null references public.source_records (id),
    normalization_version text not null check (length(normalization_version) between 1 and 64),
    normalized_text text not null check (length(normalized_text) between 1 and 20000),
    normalized_hash text not null check (normalized_hash ~ '^[0-9a-f]{64}$'),
    created_at timestamptz not null default now(),
    primary key (source_record_id, normalization_version)
);

create table voc_private.input_capabilities (
    token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
    run_id uuid not null,
    stage text not null check (stage = 'ingest'),
    lease_generation bigint not null check (lease_generation > 0),
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    redeemed_at timestamptz,
    foreign key (run_id, stage) references voc_private.collection_stages (run_id, stage),
    check (expires_at > created_at and expires_at <= created_at + interval '5 minutes')
);

alter table voc_private.collection_runs enable row level security;
alter table voc_private.upload_manifests enable row level security;
alter table voc_private.collection_stages enable row level security;
alter table voc_private.dispatch_events enable row level security;
alter table voc_private.worker_scopes enable row level security;
alter table voc_private.collection_row_outcomes enable row level security;
alter table voc_private.normalized_records enable row level security;
alter table voc_private.input_capabilities enable row level security;
revoke all on all tables in schema voc_private from public, anon, authenticated;
revoke execute on all functions in schema voc_private from public, anon, authenticated;
-- Explicitly revoke PUBLIC EXECUTE immediately after creating each future
-- function. A schema-specific default REVOKE cannot undo global defaults.

-- Apply client write revocations only in the later activation migration that
-- supplies replacements. Keep this schema out of the exposed Data API schemas.
commit;
