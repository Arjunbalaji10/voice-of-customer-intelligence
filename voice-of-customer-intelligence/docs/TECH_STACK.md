# Technology stack

The current demo uses Next.js, React and TypeScript for the local workspace, with Tailwind and shared CSS for presentation. The Python 3.14 pipeline handles ingestion, classification, embeddings and clustering using its bundled local model. The guest workspace uses local session and snapshot storage. Supabase JS and SSR support the separate account path. The dated Phase 4A notes below record the original foundation. See the [current verification results](FINAL_INSPECTION_REPORT.md).

## Approved decisions

The Next.js/TypeScript/Tailwind frontend and Supabase JS/SSR clients are installed. Phase 4A implements local server-side Auth/protected reads and a zero-dependency isolated Python security/test foundation. Read-only service metadata is reachable after network escalation, but live schema/permissions and successful Auth remain unverified. The initial Supabase PostgreSQL migration is prepared locally and was not applied by this work. No processing worker/model/orchestration component is implemented.

| Area | Technology | Role and constraint |
| --- | --- | --- |
| Frontend | Next.js | UI and appropriate server-side web integration |
| Styling | Tailwind CSS | Consistent UI styling |
| Database | Supabase PostgreSQL | Approved hosted PostgreSQL; five-table foundation and RLS prepared, not applied |
| Identity foundation | Supabase Auth + SSR 0.12.7 | Server-handled Auth/PKCE, HttpOnly sessions and verified owner reads implemented locally; live Auth and isolation tests pending |
| Frontend database SDK | `@supabase/supabase-js` | Installed; uses public URL/publishable key; no service-role key in frontend |
| Vector search | pgvector | Planned PostgreSQL similarity search; no extension or vector table created yet |
| Orchestration | Self-hosted n8n Community Edition | Automatic CSV processing and permitted social ingestion workflows |
| Processing | Python | Reusable ingestion, ETL, analysis, embeddings, clustering, and RAG modules |
| Optional API | FastAPI | Introduce only when a justified HTTP boundary requires it |
| AI analysis | LLM with structured output | Sentiment, ABSA, and topic classification with schema validation |
| Embeddings | Open-source model | Initially local, subject to hardware feasibility |
| Version control | Git and GitHub | Existing parent Git repository; remote actions deferred |

## Decisions deliberately deferred

Frontend versions are recorded in `frontend/package.json` and its lockfile; SSR 0.12.7 is the only new direct dependency in Phase 4A. The root `.venv` uses Python 3.14.7 with no third-party runtime dependencies; driver/control infrastructure remains deferred. Phase 3's restricted polling-worker procedures, private input Storage and n8n controls remain the target architecture. Compatibility/managed privileges and deployment remain unverified; see [runtime assessment](RUNTIME_ASSESSMENT.md). LLM/embedding model, dimension, inference runtime and connector authentication remain deferred behind benchmarks/permission review. No Docker, additional cloud provider, hosted model subscription, or separate vector service is assumed.

## Cost policy

Target development cost is ₹0 using existing local hardware, connectivity, and the approved Supabase project within free-tier limits. This is a budget target, not a guarantee of unlimited hosted resources. Open-source software does not guarantee zero resource cost or free external API access. Validate hardware capacity, licenses, API permissions, and any usage limits before choosing a runtime or enabling a connector.

Supabase was explicitly approved for the frontend and database foundation. Do not add paid infrastructure, upgrade a plan, or introduce unnecessary technology without explaining the need and obtaining approval. Do not assume that YouTube, Instagram, X, or an LLM provider offers suitable free access.
