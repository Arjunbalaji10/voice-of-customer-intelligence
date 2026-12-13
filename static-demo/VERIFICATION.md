# Static demonstration verification

Verified locally on Windows with Node.js 24.21.0 and Chromium. The implementation adds only `static-demo/` on `hosted-demo/static-synthetic`, based on release `9392aca848e473a9e8140dbe4c1dc8f817100d34`.

- Clean lockfile dependency installation and static production build passed.
- Dashboard and `/evaluation.html` loaded over an ordinary static HTTP server.
- The dashboard displays the approved 250-record synthetic snapshot, 182 records with classified complaints, 10 issue clusters and seven stored recommendation candidates.
- Existing sentiment/bar charts, purple headings, Inter/IBM Plex Sans typography and rounded panels rendered.
- All navigation anchors and the evaluation-page link worked.
- Dark was the default with a Light OS preference. Light/Dark selection survived reload and navigation.
- Mobile layout had no horizontal overflow at a 390-pixel viewport.
- Preserved evaluation scorecard, classification/evidence/discovery metrics and limitations loaded without backend services.
- The three static downloads returned the approved source bytes.
- Browser verification observed no backend API calls, external network calls, JavaScript exceptions, console errors or failed HTTP responses.
- Live CSV processing, semantic search, server-backed Ask AI and account functionality are explicitly unavailable. No fake loading or generated responses are presented.
- Build validation checks the unchanged release manifest and the three approved synthetic input hashes; all dashboard records carry the original `[SYNTHETIC]` marker.
- Release source files, both release manifests, four frozen inputs, all protected original files and private studies are unchanged. Dependencies, generated output, browser tools, logs and screenshots are not committed.

This verifies a local static build, not a completed Render deployment. The published standalone release remains unchanged. Render deployment uses the exact manual Static Site settings in this directory's README. No Docker, Python server, Supabase configuration or authentication service is introduced.
