# Initial data model

Status: **proposed migration, not applied**. The SQL is [202612050001_initial_voc_foundation.sql](../migrations/202612050001_initial_voc_foundation.sql). This is a Supabase PostgreSQL design, not a report of existing remote tables. No customer records, Auth flows, connectors, or AI components are created.

## Tenancy and normalization

| Relationship | Cardinality and purpose |
| --- | --- |
| `auth.users` -> `workspaces` | One user may own multiple business or research workspaces |
| `workspaces` -> `projects` | One workspace contains multiple independent research initiatives |
| `projects` -> `data_sources` | One project contains reusable source identities |
| `data_sources` -> `imports` | One source has multiple CSV uploads or API collection attempts |
| `data_sources` -> `source_records` | One source contains deduplicated original feedback |
| `imports` -> `source_records.first_import_id` | One import is the first-insertion provenance for many records |

Business and research boundaries belong to workspaces and projects, not hard-coded Urban Company columns. Urban Company can be one workspace; a different business can have another workspace owned by the same or another Auth user. Teams and shared project access are deferred.

The entities separate tenant ownership, research metadata, source identity, collection attempts, and raw feedback. Child rows do not duplicate workspace ownership or project metadata. One deliberate redundant key is `source_records.data_source_id`, because source-scoped uniqueness cannot use a join through an import in a PostgreSQL index. A composite FK `(first_import_id, data_source_id)` ensures that the record's source always matches its import. This is constrained redundancy, not an independently editable tenant field.

## Fields

All primary keys are generated UUIDs. All timestamps use `timestamptz`; PostgreSQL stores instants independently of the display time zone. Mutable tables have database-managed `updated_at` triggers. Raw records have `created_at` only because ordinary clients cannot update them.

### `workspaces`

| Column | Type | Meaning |
| --- | --- | --- |
| `id` | UUID | Workspace identity |
| `owner_user_id` | UUID, required | FK to `auth.users(id)`; defaults to `auth.uid()` |
| `name` | text, required | Business or research-space label, up to 200 trimmed characters |
| `description` | nullable text | Human description |
| `created_at`, `updated_at` | timestamps | Database lifecycle |

There is initially one owner per workspace, no membership table, and no automatic workspace creation on signup. Only the managed Auth table's primary key is referenced. Deleting an Auth owner with existing workspaces is restricted until ownership or retention is handled explicitly.

### `projects`

| Column | Type | Meaning |
| --- | --- | --- |
| `id`, `workspace_id` | UUIDs | Identity and required workspace FK |
| `name`, `description` | text | Required label and optional research description |
| `status` | constrained text | `active` or `archived` |
| `created_at`, `updated_at` | timestamps | Database lifecycle |

### `data_sources`

| Column | Type | Meaning |
| --- | --- | --- |
| `id`, `project_id` | UUIDs | Identity and required project FK |
| `source_type` | constrained text | `csv`, `youtube`, `instagram`, `x`, or `other_api` |
| `source_identity` | required text, 1-512 characters | Stable adapter-defined record-ID namespace |
| `name`, `description` | text | Required display label and optional description |
| `source_url` | nullable text | Original source-level URL, where available |
| `status` | constrained text | `active` or `disabled` |
| `created_at`, `updated_at` | timestamps | Database lifecycle |

`(project_id, source_type, source_identity)` is unique. Reuse the same source row across imports. For CSV, the identity names a stable logical dataset, not an upload filename. For social APIs it must describe the namespace in which record IDs are unique, such as a platform account, channel, or appropriately scoped feed. Define adapter-specific canonicalization before implementing a connector. Preserve opaque identifiers as text; do not cast them to integers or indiscriminately lowercase them.

`source_type` identifies the source family; `imports.import_method` identifies delivery. A CSV export from YouTube can therefore use a `youtube` source and a `csv` import. CSV-only sources should use CSV imports; future adapter validation enforces valid combinations. The initial SQL does not implement connector-specific cross-table rules or API permission checks.

Changing a display label or URL does not change source identity. Source type, identity, and project association cannot be updated by authenticated API clients. Store no API tokens, connection strings, signed credential-bearing URLs, or arbitrary secrets on sources.

### `imports`

| Column | Type | Meaning |
| --- | --- | --- |
| `id`, `data_source_id` | UUIDs | Attempt identity and required source FK |
| `import_method` | constrained text | `csv` or `api` |
| `idempotency_key` | nullable text, up to 200 characters | Optional caller-generated request key, unique per source |
| `file_name`, `file_sha256` | nullable text | Required together for CSV; both absent for API |
| `status` | constrained text | `queued`, `running`, `succeeded`, `partially_succeeded`, `failed`, `cancelled` |
| `records_seen` | nonnegative integer | Rows/items encountered in this attempt |
| `records_inserted` | nonnegative integer | New raw records inserted by this attempt |
| `duplicate_records` | nonnegative integer | Items matching already-known source identities |
| `rejected_records` | nonnegative integer | Invalid items rejected by future validation |
| `error_code`, `error_message` | nullable bounded text | Sanitized diagnostic summary, never credentials or raw review payloads |
| `started_at`, `finished_at` | nullable timestamps | Collection attempt timing |
| `created_at`, `updated_at` | timestamps | Database lifecycle |

The SHA-256 is lowercase hexadecimal over the exact original file bytes. File contents, upload storage, and buckets are not created by this migration. `file_name` is descriptive, not a storage path or deduplication identity. A later deliberate reimport may create a new import with the same file hash; an optional idempotency key prevents duplicate creation of the same requested attempt.

Queued imports have no start/finish timestamp. Running imports have a start only. Successful/partially successful imports have both. Failed/cancelled imports have a finish and may have no start if they ended before execution. Finish cannot precede start or creation. Outcome counts cannot exceed `records_seen`; terminal successful outcomes account for every seen item. `succeeded` has no rejected items; `partially_succeeded` has at least one rejected and at least one inserted or duplicate item. An all-rejected nonempty attempt should be `failed`. An empty successful collection is valid.

These constraints validate row consistency, not a workflow state machine. Future workers must enforce allowed transitions, reconcile counters with actual committed writes, and update related counters/status atomically. Counters and status describe collection only; they do not imply completed sentiment analysis or embeddings.

### `source_records`

| Column | Type | Meaning |
| --- | --- | --- |
| `id`, `data_source_id` | UUIDs | Canonical record and required source identity |
| `first_import_id` | UUID | Required first-insertion provenance; composite FK enforces source match |
| `external_record_id` | nullable text, up to 512 characters | Stable platform/review ID, preserved as opaque text |
| `fallback_record_key` | nullable SHA-256 text | Required when no external ID exists; absent otherwise |
| `source_row_number` | nullable positive bigint | One-based logical CSV data-row ordinal, excluding the header |
| `original_text` | required nonblank text | Original review/comment without trimming, cleaning, translation, or AI replacement |
| `source_url` | nullable text | Original review/comment URL, where available |
| `source_created_at` | nullable timestamp | Original publication/creation time, unknown allowed |
| `collected_at` | required timestamp | When the source text was collected; supplied explicitly by the future collector |
| `language_code` | nullable text | BCP-47-style language tag; unknown is NULL |
| `rating_value` | nullable numeric(8,3) | Source rating, not a normalized sentiment score |
| `rating_scale_min`, `rating_scale_max` | nullable numeric(8,3) | Original rating scale bounds |
| `created_at` | timestamp | When this row was inserted into PostgreSQL |

Ratings must either be entirely absent or include a finite value and valid finite bounds with min < max and value inside the range. No five-star assumption is made. Do not invent a scale for a source that does not supply one. Language syntax is checked, not registry membership or automated language detection. Non-text media and rating-only/empty-text records are outside this initial raw-text contract and should be rejected or handled by a later reviewed schema change.

URLs and original text are stored verbatim as nonblank text when supplied. The SQL does not parse URLs; future ingestion must validate them and exclude credentials. Render text as untrusted content and validate clickable URL schemes in the UI. Unknown external IDs, publication times, language, URLs, and ratings remain NULL rather than fabricated values.

## Deduplication contract

1. Resolve the stable `data_sources` row. Its unique key prevents accidentally creating two identical source namespaces within a project.
2. If a trustworthy external record ID exists, use `(data_source_id, external_record_id)`. A partial unique index enforces this under concurrent writes. CSV IDs and API IDs must share the same namespace to deduplicate across transports.
3. If no external ID exists, require `fallback_record_key`. For CSV, calculate SHA-256 over UTF-8 bytes of `csv:v1:<file_sha256>:<logical_row_number>` with no surrounding whitespace or newline; the ordinal is a positive base-10 integer without leading zeros. Use the parsed data-row ordinal, not the physical line number, because quoted CSV cells may contain newlines. Persist that ordinal in `source_row_number`.
4. `(data_source_id, fallback_record_key)` is unique for records without external IDs. Identical file bytes and the same row retried against the same source collide; two identical-text reviews in different rows remain distinct.
5. For an API record without an external ID, the future adapter must define a versioned stable locator before it is accepted. Do not substitute a random key or text-only hash. No such adapter is implemented here.

This fallback does not deduplicate edited, reordered, or differently encoded CSV files, nor link an ID-less CSV row to a later API record with an external ID. Deduplication is intentionally per project/source, not across unrelated businesses or research projects. Do not silently merge records based on similar or identical text. A unique conflict is an expected duplicate, not permission to overwrite raw text. Future ingestion should use an appropriate `ON CONFLICT ... DO NOTHING` strategy and reconcile outcome counters; it is not implemented in this migration.

The database enforces uniqueness and hash shape, not whether an application computed the locator correctly. CSV row ordinals and adapter contracts must be validated by future ingestion. The initial model records only first insertion, not every later observation or source edit. Duplicate attempts update their counters but do not replace `first_import_id` or original evidence. A record-observation or revision table can be reviewed later if that lineage becomes necessary.

## Indexes and deletion

Primary keys, the source identity unique key, and `imports(id, data_source_id)` support identity and referential integrity. Additional indexes cover workspace ownership, project lookup, source import history, optional idempotency keys, first-import lookup, source collection-time feeds, and both deduplication paths. Each FK's referencing columns have an index with an appropriate leading key.

All FKs use `ON DELETE RESTRICT`. Owners can delete empty workspaces, projects, and sources; populated ones remain protected. Imports and raw records have no authenticated delete permission, and raw records have no update permission. This preserves evidence against ordinary application edits but is not a legal retention policy or tamper-proof audit system: privileged database roles can still change data. Define an authorized deletion/retention process before collecting real data; no automatic purge is implemented.

## RLS and privileges

All five public tables explicitly enable RLS. SQL grants are reset for `PUBLIC`, `anon`, and `authenticated`, then narrowed:

| Actor/table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| Unauthenticated `anon`, all tables | Denied | Denied | Denied | Denied |
| Owner: workspaces | Own | Owner must equal `auth.uid()` | Name/description only | Empty workspace only |
| Owner: projects | Own workspace | Own workspace | Name/description/status only | Empty project only |
| Owner: data_sources | Own project | Own project | Name/description/source URL/status only | Empty source only |
| Owner: imports | Own source | Own source | Status, counters, diagnostics, start/finish only | Denied |
| Owner: source_records | Own source | Own source and matching import FK | Denied | Denied |
| Other authenticated users | No visible rows | Denied for unowned parents | No access to unowned rows | No access to unowned rows |

The workspace policy compares the owner to `(select auth.uid())`. Child policies use RLS-filtered parent SELECTs along an acyclic chain, with no recursive membership policy or `SECURITY DEFINER` bypass. UPDATE policies check both old and new rows. Column grants prevent changing IDs, parent relationships, ownership, or source identity through an authenticated client. The composite import FK prevents attaching a record to another source's import even within the same owner's workspaces.

The timestamp trigger is `SECURITY INVOKER`, has an empty fixed `search_path`, and has no client EXECUTE grant. It is not a callable administrative RPC. A migration/table owner or role with BYPASSRLS, including Supabase's service role, can bypass these policies; SQL Editor checks as `postgres` do not demonstrate user isolation. No service-role key is required, read, printed, or added to this repository.

Phase 4A implements a server-handled Auth session flow locally, plus an owner-filtered workspace read using the user's JWT. Successful live Auth and actual RLS remain unverified. Unauthenticated publishable-key requests should remain denied by this prepared SQL; the service connectivity check proves no table access. Trusted worker identities/procedures and the owner-write hardening draft remain unapplied review work. A future membership table may extend access without changing raw-record provenance, but requires new policies and tests.

## Review and validation limits

This foundation is source-controlled SQL only. It has not been executed against Supabase or a local database. Static checks cannot prove PostgreSQL acceptance or runtime RLS behavior. After approval and manual application, use the [application guide](../README.md) and [read-only verification queries](verify_foundation.sql). Do not interpret an empty result under an unauthenticated request as proof that two populated tenants are isolated.

References: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Auth user foreign keys](https://supabase.com/docs/guides/auth/managing-user-data), [PostgreSQL partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html).
