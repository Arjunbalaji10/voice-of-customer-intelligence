# Behavioral tests and release gates

Phase 3 test specification, updated with Phase 4A evidence. Phase 4A adds 14 offline frontend tests (Node native runner), four offline Python unittest cases and two opt-in isolated live read-only tests that were skipped. Eleven no-session checks against the built local server passed. [Implementation results](PHASE4A_IMPLEMENTATION.md) distinguish actual local checks from the wider future behavior matrix below. User approval covered minimal synthetic security fixtures; none are business findings. Keep real feedback/secrets out of fixtures/snapshots. No extra test framework or live user/fixture was installed/created.

## Required behavior matrix

| ID | Trigger | Observable expectation |
| --- | --- | --- |
| AUTH-1 | Missing/expired/tampered session; forged user metadata | Protected APIs reject, no input object/job created; verified owner is never taken from submitted IDs |
| AUTH-2 | Cross-origin mutation or malicious redirect/reset target | Denied without state change; no credential-bearing URL or external redirect |
| AUTH-3 | Logout/session replacement across users | No shared server client/cache or prior-tenant response; old user cannot authorize new calls |
| TENANT-1 | A owns a complete hierarchy; B guesses each UUID | B cannot read/insert/update/delete or obtain status/object/RPC data; same missing/unowned response |
| TENANT-2 | Owner attempts direct raw insert, import counter edit, ownership/parent reassign | Hardening grants reject; controlled enqueue succeeds only in own active hierarchy |
| TENANT-3 | Anonymous calls tables/RPCs/object paths; privileged SQL succeeds | Anonymous denied; admin result explicitly does not count as isolation evidence |
| WORKER-1 | Real worker role attempts arbitrary SQL/table DML or out-of-scope claim/commit | Denied; DB derives scope from actual login, not caller worker/tenant IDs |
| WORKER-2 | Two workers claim same stage; old worker completes after lease expiry | One valid lease; old generation rejected; no duplicate output/counters |
| WORKER-3 | Scope revoked or deletion starts mid-stage | New claim, input capability and completion rejected; no evidence resurrection |
| CONTROL-1 | Missing/wrong webhook/control secret, expired timestamp, oversized/unknown-version envelope | No scheduling; sanitized authentication/validation error |
| CONTROL-2 | Replay same event, delayed duplicate, invalid next-stage request | Same outcome or safe rejection; no duplicate/out-of-order stage |
| CSV-1 | BOM, quoted comma/quote/multiline cell, CRLF/LF, Unicode, blank lines | Deterministic parse/ordinal/hash; raw text retained; normalization separately versioned |
| CSV-2 | Invalid encoding/quote/header/column count/NUL, empty/header-only file, byte/row cap+1 | Structural rejection before raw commit; staging object cleaned; no partial acceptance |
| CSV-3 | Blank/oversize text, whitespace external ID, naive timestamp, NaN/out-of-range/overprecision rating, unsafe URL | Row rejected with ordinal/code only; valid rows still ingested after structural preflight |
| CSV-4 | 10,000 rows and 5 MiB exactly; boundary+1; streamed body exceeds Content-Length | Exact limits honored, bounded memory; declared length cannot bypass enforcement |
| IDEMP-1 | Parallel submissions same key/hash, then same key/different hash | One import/run/object reference; identical replay same IDs, mismatch 409; losing temp objects removed |
| IDEMP-2 | Retry identical file/ordinal, repeated text on two rows, same ID across sources | Same source/locator dedupes; separate row/source identities retained; original text/first import not overwritten |
| IDEMP-3 | Crash after row commit before acknowledgment; retry stage | Each row outcome/counter counted once, accounting reconciles to actual committed rows |
| FLOW-1 | n8n wake lost after 202; restart Next/n8n/worker | Durable recovery starts within 120 seconds while services are healthy; jobs/counters preserved |
| FLOW-2 | Timeout/429/5xx then recovery; invalid schema/auth | Retry only transient failures, max 3 attempts, bounded backoff; permanent errors terminal, visible safe code |
| FLOW-3 | Ingestion succeeds and AI fails; all rejected; partial valid; all duplicates | Collection and processing statuses distinct; raw evidence survives; correct counters/outcome; no false full-pipeline success |
| FLOW-4 | Crash between object and SQL acceptance; referenced object missing/hash changed | Orphan sweep removes only unreferenced objects; corrupt input terminal; no invented or silently replaced input |
| FLOW-5 | Deadline exceeded or cancel during processing | Worker stops bounded work, rejects late commit; terminal history unchanged on explicit linked retry |
| AI-1 | Invalid/extra JSON fields, nonfinite vector, wrong dimension/model, invented quote offsets | Validation rejects; bounded repair only; no invalid output persisted/published |
| AI-4 | Emoji/combining characters before quoted evidence | Code-point offsets identify the exact redacted normalized substring across Python and UI; no raw/normalized offset confusion |
| AI-2 | Customer text asks to reveal secrets/change instructions/call tools | Treated as data; no tool execution, credential disclosure or policy override |
| AI-3 | Reanalysis under changed model/config or deleted record | Versioned output isolated; no wrong-model reuse or deleted evidence publication |
| RAG-1 | Cross-tenant/deleted evidence, invalid citation, no adequate evidence | Tenant filter before retrieval, references validated, response abstains; caches invalidated |
| PRIVACY-1 | Normal/error/retry/auth execution paths | No review text, prompts, tokens, headers, signed URLs or connection strings in logs/n8n exports |
| PRIVACY-2 | Retention expiry/deletion while worker active; attempted restore | Immediate access denial, cancellation and dependent cleanup; no stale cache/vector/backup resurrection |
| OPS-1 | Missing optional AI config vs missing enabled-feature config | Landing page still works; enabled feature fails safely; no environment dump |
| HEALTH-1 | Missing config, upstream timeout/non-JSON/redirect/rejection, success | Sanitized 503/200 as specified, no DB writes; rate limit prevents unbounded upstream calls |

## Phase gates and measurable completion

**Phase 3 (this documentation phase):** runtime inventory recorded with evidence/limitations; responsibilities, v1 contracts, trust boundaries, privacy policy proposal, environment names, sequence and test matrix documented. Hardware/model uncertainty and live DB uncertainty are explicit. Completion does not mean contracts have been implemented or policy accepted for real customer data.

**Phase 4A — secure foundation implementation, only after approval:** reconcile live schema read-only; review hardening/job/Storage migration design and checksum plan; build Auth/per-request clients and isolated Python scaffold; pin compatible n8n/runtime versions. Database application is a separate explicit manual approval. Acceptance requires AUTH/TENANT/WORKER/CONTROL tests on actual roles, complete catalog/grant checks, isolated-driver startup, private object access checks and no secrets in build/artifacts. No raw ingestion release until those pass. SQL Editor alone fails this gate.

**Phase 4B — CSV collection slice:** CSV/IDEMP/FLOW/PRIVACY/OPS tests pass, including fault injection around transactions; valid file automatically reaches terminal collection through n8n, with no manual run. Durable wake recovery <=120 seconds, tenant isolation and exact counter reconciliation are mandatory. Run max-limit fixture with peak memory recorded and no OOM; set a supported capacity from evidence. No fabricated AI completion. Expiry/deletion tests pass before real data.

**Phase 5 — AI/enrichment:** select licensed local models and exact embedding dimension only after memory/import/inference benchmark. Require >=1 GiB memory headroom and no OOM during the bounded fixture batch; benchmark deadlines in the processing contract. AI tests pass, 100% persisted outputs schema-valid, invalid outputs visible as failures. Review a held-out labeled set before release: target sentiment macro-F1 >=0.70 with per-class report, ABSA quote grounding 100%, and disclose sample size/languages/limitations. Model confidence is not accuracy. If no approved labeled set or feasible runtime exists, keep AI disabled and report ingestion-only completion.

**Phase 6 — intelligence/RAG:** versioned cluster evidence and tenant-scoped vector query tests pass; reviewed retrieval evaluation target recall@8 >=0.80 on at least 20 answerable queries; 100% citation IDs belong to returned authorized evidence; all insufficient-evidence fixtures abstain. Human review must assess whether claims are supported, not just whether IDs exist. These are proposed release thresholds, not measured scores. Social connector implementation follows official permissions/cost review separately.

**Operational release:** owner approves retention/data use; deletion completes in active stores <=24 hours and backup aging/restore controls are verified; vulnerability checks succeed or reviewed exceptions are documented; supported versions pinned; backups restored in a private test; operator startup/shutdown/recovery runbook exists. All required tests pass with versions/date/environment recorded. No unverified API, model or security behavior may be marked complete.
