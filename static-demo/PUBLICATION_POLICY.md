# Publication policy reassessment — Task 18G

Reviewed 13 December 2026. This supersedes the earlier blanket private-only conclusion **only for the identified public aggregate artifact**. It does not change the original standalone application's authorization framework or approve the private multi-source study.

## New verified evidence

The official public Kaggle metadata endpoint returned HTTP 200 and confirmed:

- Dataset: `prajwaldongre/urban-company-customer-service-reviews`, ID 4527678.
- Publisher: Prajwal Dongre; title: Urban Company Customer Service Reviews.
- Licence designation: **CC0: Public Domain**.
- Current version: **2**, updated `2024-03-03T06:30:33.103Z`.
- Stated origins: MouthShut and Amazon.
- The official file-list endpoint confirms `Urban_company_reviews.csv`, **176,320 bytes**.

Evidence:

- https://www.kaggle.com/api/v1/datasets/view/prajwaldongre/urban-company-customer-service-reviews
- https://www.kaggle.com/api/v1/datasets/list/prajwaldongre/urban-company-customer-service-reviews
- https://www.kaggle.com/datasets/prajwaldongre/urban-company-customer-service-reviews

The existing local input has that exact filename/byte length, the described five-column schema, 220 rows and SHA-256 `7edcfa7b6f1891bb44ebf44172bdaa9005a45b6be9e50cea328984bfa46b5a43`. Kaggle supplies no remote checksum here; exact remote byte identity is not asserted. No new reviews were downloaded or collected.

## Internal decisions revised

The previous `private academic analysis` scope, blanket `pending_review` handling and `PRIVATE: do not publish` labels are project decisions, not themselves third-party licence terms. The project owner can revise their application to a separately reviewed aggregate publication. Their existence is no longer treated as proof that all statistics are externally prohibited.

The earlier evidence status “reported CC0, not currently verified” is superseded: the publisher's current official metadata now confirms the CC0 designation. Requiring affirmative permission to republish original review expression is different from evaluating non-identifying statistics; this decision does not assume they require identical treatment.

`authorization/real-review-publication.json` records the revised dataset-specific scope and binds the exact public artifacts. It does not alter or delete historical source records, grant new permissions for all data, empty any registry, or enable real-review uploads in the standalone application.

## External rights and remaining uncertainties

CC0 waives the affirmer's own copyright/related rights. It does not verify ownership of upstream text or remove privacy/publicity rights. The project owner's approval is not a third-party copyright grant. The publisher's authority over individual MouthShut/Amazon reviews and upstream collection circumstances remain unverified. No raw-content republication is approved.

The publication decision relies on the verified publisher CC0 designation, source identity evidence, the owner's approval of project-created statistics, and the deliberately non-expressive aggregate artifact. Counts and statistics differ from reproducing review expression. This is not a universal legal determination about every jurisdiction, database right or contract, and it does not authorize new scraping or collection.

References:

- https://creativecommons.org/publicdomain/zero/1.0/legalcode
- https://creativecommons.org/publicdomain/zero/1.0/deed.en
- https://www.copyright.gov/help/faq/faq-protect.html

## Public artifact and analysis

The unchanged existing normalizer accepted **218 of 220** source reviews, rejected **2**, and detected **0 duplicates**. The unchanged offline Discovery pipeline analyzed those **218** accepted records:

- Classified complaint records: **95**, or **43.58%** of analyzed records.
- Sentiment: **94 negative, 62 mixed, 32 unknown, 26 positive, 4 neutral**.
- Issue clusters: **19**; recurring clusters: **8**; emerging candidates: **0**.
- Recorded source calendar dates: **2018-03-12 to 2024-02-25**; timezones unverified.

No timezone was invented to convert date-only reviews into precise UTC instants. A zero emerging-candidate count is not evidence of stable current service performance. It is displayed with the engine's trend-sufficiency caveat. This small historical sample is not representative of all Urban Company customers. The separate frozen synthetic benchmark does not establish accuracy on these real reviews.

Only broad topic/service/pain-point counts, sentiment totals, rates, anonymized cohort sizes and existing generic recommendation templates are published. Review text, titles, per-review dates/ratings, IDs, keywords extracted from raw text, personal identifiers and original private study contents are absent. No full raw analysis output is written into the publication checkout. The public file is built through an explicit aggregate allowlist, and the static build rejects review-level fields and artifact hash changes.

The 5,757-record private multi-source study remains excluded: its Google Play, Reddit, YouTube and Quora inputs have not acquired a verified public publication basis through this review. They are not mixed into the Kaggle-only aggregate.
