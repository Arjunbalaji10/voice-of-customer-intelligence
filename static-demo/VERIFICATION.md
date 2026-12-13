# Static aggregate integration verification — Task 18G

Focused production build and Chromium checks passed for both dataset selections. The existing Render build command and publish directory are unchanged.

- Real reviews are selected by default: 218 analyzed reviews, 95 complaints, 43.58% complaint share and 19 clusters.
- Sentiment totals reconcile to 218, including mixed and unknown classes. The public artifact contains only aggregate fields.
- Switching to Synthetic changes all relevant metrics, sentiment, complaint topics, 10 clusters, pain points, service coverage, recommendations and provenance; switching back restores the real aggregate.
- Real-review excerpts and record IDs are not rendered or included in the aggregate download. Synthetic evidence remains clearly identified as fictional.
- Existing navigation, purple headings, rounded surfaces, fonts and mobile layout remain. Dark defaults and persistent Dark/Light switching passed.
- Evaluation loads its original synthetic benchmark and the downloaded evaluation bytes match the preserved artifact.
- Local browser checks observed no backend requests, JS exceptions, console errors or HTTP failures.
- Source publication scope and aggregate artifact hashes are validated by the build. No source reviews were downloaded, scraped or copied into the checkout.
- The original 52 protected files, three private saved studies, four frozen inputs and standalone release are preserved. The full original test suites are not rerun for this isolated static change.

Permission distinctions and remaining external uncertainties are recorded in `PUBLICATION_POLICY.md`; owner approval is not presented as third-party copyright permission. Real data comes only from the identified Kaggle corpus; the private multi-source study is excluded. Local validation is separate from live Render deployment verification.
