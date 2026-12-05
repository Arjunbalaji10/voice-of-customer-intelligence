# Technology stack

## Approved decisions

All entries describe intended use. No dependencies or services have been installed or configured by this foundation task.

| Area | Technology | Role and constraint |
| --- | --- | --- |
| Frontend | Next.js | UI and appropriate server-side web integration |
| Styling | Tailwind CSS | Consistent UI styling |
| Database | PostgreSQL | Relational application, feedback, analysis, and run data |
| Vector search | pgvector | Vector storage and similarity search in PostgreSQL |
| Orchestration | Self-hosted n8n Community Edition | Automatic CSV processing and permitted social ingestion workflows |
| Processing | Python | Reusable ingestion, ETL, analysis, embeddings, clustering, and RAG modules |
| Optional API | FastAPI | Introduce only when a justified HTTP boundary requires it |
| AI analysis | LLM with structured output | Sentiment, ABSA, and topic classification with schema validation |
| Embeddings | Open-source model | Initially local, subject to hardware feasibility |
| Version control | Git and GitHub | Existing parent Git repository; remote actions deferred |

## Decisions deliberately deferred

Exact versions, Python package tooling, database client, LLM and embedding model, inference runtime, deployment packaging, upload storage, and connector authentication details will be selected in an approved milestone. No Docker, cloud provider, hosted model subscription, or separate vector service is assumed.

## Cost policy

Target development cost is ₹0 using existing local hardware and connectivity. Open-source software does not guarantee zero resource cost or free external API access. Validate hardware capacity, licenses, API permissions, and any usage limits before choosing a runtime or enabling a connector.

Do not introduce Supabase, paid infrastructure, or unnecessary technology without explaining the need and obtaining approval. Do not assume that YouTube, Instagram, X, or an LLM provider offers suitable free access.
