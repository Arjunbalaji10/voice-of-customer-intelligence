# Hosted candidate verification — 13 December 2026

Existing optimized production build started with `node scripts/hosted-server.mjs`; browser verification began only after `/healthz` returned 200 with `status: ready`.

## Verified locally

- Default approved real-review aggregate: 218 analyzed reviews; Dark default, Light and System switching; aggregate JSON/CSV downloads.
- Synthetic live Discovery: 240 normalized records, successful collection; semantic query returned 8 hits; retrieval Ask AI returned `answered`. Original search UI and live JSON/issue CSV downloads passed.
- Actual CSV upload form: 250 fictional rows, 239 accepted, 11 duplicates, zero rejected.
- Secure/HttpOnly/SameSite=Strict session cookie; separate browser session cannot restore another session's study and receives 409 for its revision query.
- Post-fix mobile document overflow check passed after upload at 390px. Additional aggregate/upload selector checks at 320, 390 and 820px passed: document and selector remain within viewport.
- No browser exceptions or external service requests observed in the focused workflow. Evaluation navigation passed.
- Simulated HTTPS termination over local HTTP with canonical public Host/Origin: health/session/read 200, Secure cookie; hostile Origin 403, incorrect Host 421 despite forwarding headers, unavailable endpoint 404. This is not a real TLS/Render integration test.
- Final integrity check: all 52 original protected files, 3 private saved studies, 4 frozen inputs in each original/package/publication copy, 40 engine source files and 2 approved aggregate hashes unchanged. Final submission package manifest retains SHA-256 `6eccfc756dfa6f3cd4fb11e45692059baa29de7c149b38054e0a62de5feb0abd`.
- Scoped scan of 474 candidate files found no recognized credential patterns or forbidden runtime/private filenames; not a guarantee against every possible secret. Git whitespace check passed. Existing checkpoint TypeScript/lint/build and focused tests remain applicable; no implementation edits or full-suite rerun during this continuation.

Private verification evidence is outside the publication repository in workspace `.task18h-work`: `browser-resumed.log`, `browser-results.json`, `resumed-supplement-results.json`, `resumed-supplement.log`, and `integrity-results.json`. It is intentionally not published.

## Docker and deployment limitations

Docker executable is unavailable on this host. Dockerfile/context reviewed for Node 24/Python 3.14, locked install, frontend/engine/collector/registry/approved aggregate/synthetic evaluation and fixture paths, nonroot UID/GID 10001 and owned `/tmp/voc-work`; local Windows virtualenv/build output and private data are excluded. Actual Linux image build, nonroot runtime writes, memory/load and restart behavior remain unverified and must pass on Render or a Docker-capable host.

No Render service, existing static site, domain or deployment setting was changed. Follow `HOSTED_APPLICATION.md` to create a NEW Docker Web Service; retain the existing Static Site until the new service passes health, HTTPS/cookie/origin, session isolation, dataset/upload/search/Ask AI/export and restart checks. Use one instance and measure memory for Next plus one Python job before wider use. Aggregate review-level evidence is unavailable; live evidence requires synthetic or authorized uploads. Ask AI is retrieval-only; uploads/results are ephemeral and private prepared research is excluded.
