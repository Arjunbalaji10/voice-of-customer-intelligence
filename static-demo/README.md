# Static review analysis demonstration

A static, precomputed dashboard on `hosted-demo/static-synthetic`. **Real Urban Company Reviews** is the default selection: public aggregate analysis of the publisher-labelled CC0 Kaggle corpus. **Synthetic Dataset** retains the separate existing 250-record fictional snapshot. No standalone application files, original repositories, models or frozen evaluation results are modified.

## Existing Render configuration — unchanged

- Service type: **Static Site**
- Branch: **hosted-demo/static-synthetic**
- Root directory: **leave blank (repository root)**
- Build command: `npm --prefix static-demo ci --include=dev && npm --prefix static-demo run build`
- Publish directory: **static-demo/dist**
- Environment variables: **none required**; optional `NODE_VERSION=24.21.0` pins the verified runtime.
- Routes: `/` and `/evaluation.html`. No SPA rewrite is needed.

The existing Render service should redeploy from this branch when its connected auto-deploy is enabled. No new service, Docker, Python server, Supabase integration or hosted authentication is introduced. Local HTTP verification tools are outside the repository.

## Real-review evidence and publication scope

Official Kaggle metadata confirms `prajwaldongre/urban-company-customer-service-reviews`, version 2, CC0: Public Domain, and `Urban_company_reviews.csv` at 176,320 bytes. The existing local 220-row file matches that metadata and the documented schema. No remote checksum is provided; exact remote byte identity is not claimed. No new reviews were collected or downloaded.

The project owner's Task 18G approval revises internal private-only restrictions for a narrowly scoped public aggregate. It is not third-party copyright permission. Upstream MouthShut/Amazon review ownership and collection circumstances remain unverified; raw-review redistribution is not approved. See [publication policy](PUBLICATION_POLICY.md) and [machine-readable decision](authorization/real-review-publication.json) for evidence, scope and external limitations.

The unchanged offline normalizer/pipeline analyzed **218 of 220** reviews, with **2 rejected**, **0 duplicates**, **95 complaint records (43.58%)**, **19 issue clusters**, **8 recurring clusters** and **0 emerging candidates**. Sentiment: **94 negative, 62 mixed, 32 unknown, 26 positive, 4 neutral**. Source dates span **2018-03-12 to 2024-02-25**, with unverified timezone. Missing precise instants limit trend conclusions; no dates or current-market signals are invented.

Only aggregate counts, rates, broad taxonomy/service categories, anonymous cluster sizes and existing generic recommendation templates are published. Real quotes, titles, individual values, record identifiers, extracted keywords and original private studies are absent. The 5,757-record multi-source study is not included. The real and synthetic selections have independent metrics, charts, pain points, services, clusters, recommendations and provenance.

## Static build and preservation

The build validates the preserved release manifest, original synthetic/evaluation artifacts, the aggregate approval scope and its bound output hashes. It rejects review-level fields in the public real aggregate. `dist` contains local assets, approved synthetic downloads, the public real aggregate and its publication review. Dependencies and generated output are ignored by Git.

The app reuses the original charts, evaluation components, display helpers, typography and style layers. Dark mode remains the static site's default, and Light selection persists. The compact selector and analysis disclosure do not redesign the existing navigation or cards.

AI Performance Evaluation remains the unchanged, separate frozen **50-record synthetic benchmark**. Its scores are not accuracy measurements on either dashboard selection. Live CSV processing, live semantic search, server-backed Ask AI and account functionality remain unavailable. No model runs on the static website.
