# Phase 5B annotation review record

- Reference: Phase 5B human-approved decisions supplied in the ChatGPT conversation, attachment reference f4d8a3ce-ca3f-41ae-9a27-def04c7137ea.
- Provenance: human-approved, AI-assisted reconciliation. The attached instructions supply the final decisions and specify where the human reviewer overruled or approved an AI-assisted suggestion. No separate initial human worksheet, reviewer identity, agreement statistic, or exact human review timestamp was supplied.
- Local application timestamp: 2026-12-08 23:57:10 IST (18:27:10 UTC). This is the recorded update time, distinct from the unrecorded human review time.
- Original machine-draft labels, queries, groups and manifest are preserved byte-for-byte under `history/phase5a/`. The archived manifest's feedback hash refers to the unchanged parent `feedback.csv`. The original blind and draft review CSVs remain in place as historical materials.

## Approved reference decisions

The scored files in this directory hold the approved reference values. For sentiment, the reviewer explicitly reconciled gold-09, gold-10, gold-23, gold-24, gold-29, gold-31, gold-34, gold-35, gold-46 and gold-48. The final split is 15 positive, 20 negative, 10 neutral and 5 mixed.

Gold-18 retains **scheduling and booking** over the AI suggestion of scheduling only. The only approved pain-point quote for that row is “The salon visit slipped to next week”, labeled scheduling. The evaluator permits this because complaint category sets and spans are validated separately. All 26 approved pain-point quotes were matched exactly and unambiguously against normalized, redacted model input. The 17 factor quotes were retained and validated on the same basis. Gold-48’s emoji precedes its approved booking span at zero-based code-point offsets [38, 53).

The final factor annotations are 14 direct affirmative, one attributed (gold-25), one negated (gold-23) and one speculative (gold-35). The customer assertion that support did not escalate the ticket on gold-27 is an affirmed report of a failure. It differs from a denial that a factor caused the problem. The reference has 37 record-level abstentions and 13 direct-support records.

Retrieval judgments use the approved broad topical relevance standard and include some indirect semantic matches. Query text and complaint-mode flags were preserved. The approved corrections removed the repeated gold-49 from q-08, added gold-31 to q-10 and added gold-16 and gold-18 to q-16.

The five existing groups already match the approved reference. Distinct-three is hypothesis eligible and expects a linked action. Template-repeats abstains because of template repetition. Quality-conflict abstains because of conflicting causal evidence. Limited-support abstains because no single factor has three distinct direct reports. Symptoms-only abstains because it contains no explicit contributing cause. These are reference expectations.

## Similarity adjudication

The unchanged screen checked 435 reference entries and found zero normalized external exact matches and zero internal exact duplicates. It repeated the original external flag, gold-35 versus development record cause-020 at `fixtures/synthetic/root_cause/development.csv:21` (0.6064 Jaccard). Retain gold-35 as approved. Both examples share delayed-appointment wording, but gold-35 tests speculative communication failure while cause-020 tests an attributed scheduling conflict. Retention does not establish complete independence.

The reviewer approved all 50 records. Keep pairs gold-19/gold-20, gold-19/gold-21 and gold-20/gold-21 (0.875 each) as deliberate template-repeat tests. Keep gold-22/gold-23 (0.5733) as the affirmative-versus-negated conflict test. The rerun added no flags.

## Approved protocol amendment

The project owner approved the five conditions in the Phase 5B ChatGPT amendment (attachment bcd18d20-41ac-404b-a01d-331c30d631a1). The exact human approval timestamp was not supplied. The implementation timestamp was 2026-12-09 00:04:08 IST (2026-12-08 18:34:08 UTC).

1. Allow one documented human reviewer working with AI for synthetic evaluation only.
2. Preserve the independent two-human pathway and all other safeguards.
3. Preserve the approved reference annotations, scoring rules and AI algorithms.
4. Disclose reduced review independence in evaluation outputs.
5. Require separate explicit approval before freeze or evaluation.

This pathway reflects the documented human-approved, AI-assisted reconciliation and the absence of a second independent human reviewer. The AI assistant did not act as a human reviewer. The reference validation and approved leakage decisions above still apply. The independent review protocol has not been satisfied for this packet.

## Review gate and handoff

The manifest records `single_human_ai_assisted` as the intended method. It retains `machine_draft` and `unfrozen`. Row statuses remain as originally stored. Protocol approval is separate from freeze approval. No freeze approval, freeze timestamp or final gate attestations have been added.

The next approval must separately authorize freezing this identified packet. Record a verified UTC review timestamp, review reference, and references for protocol approval, human annotation approval, reference validation, leakage adjudication and separate freeze approval. After authorized freeze, record the actual UTC freeze time, update the applicable statuses and verify all four scored-input hashes in a validation-only pass. Phase 5C evaluation remains pending separate explicit approval.


## Freeze authorization and validation ? 9 December 2026

Separate freeze approval was supplied by the project owner in the Phase 5B freeze attachment `1bd0782e-d5f5-49b3-bfc2-d72c9313cd2a`. It approves the current 50 synthetic records and annotations, the single-human AI-assisted pathway, the recorded similarity adjudication, truthful provenance and hash verification, and validation without inference. The earlier annotation approval and protocol approval remain documented separately above. A second independent human did not review the packet.

Freeze was blocked. No verified original review timestamp or explicitly timestamped final human confirmation was supplied. Also, the evaluator requires each record, query and group status to be human_reviewed, while the approved scored files are machine_draft and this request prohibits edits to those files. Explicit authorization for a status-only update and resulting hash changes is required. No annotations or gate rules were changed. There is no freeze timestamp.

Validation confirmed all four scored hashes, the historical review CSVs and Phase 5A archive, annotation totals, exact spans, query and group integrity, and an identical leakage screen with no new flags. The 11 targeted regressions passed on separate fixtures. The actual packet returned HUMAN_REVIEW_REQUIRED through direct loading before inference.


## Final authorized freeze

The owner supplied this final confirmation through the Phase 5B attachment 6726ac01-9b7a-4994-a50b-b31eedafad3f:

> My final human review confirmation timestamp is 2026-12-08T18:40:44Z. I explicitly approve all four conditions, including the 79 status-only updates, hash recalculation, dataset freeze and validation. Prepare the final Codex freeze prompt. Do not run AI evaluation.

This confirms the previously approved annotations under the single-human, AI-assisted protocol. The timestamp is the final human confirmation, distinct from the original review time, which remains unverified. No second independent human reviewer participated. Earlier freeze approval 1bd0782e-d5f5-49b3-bfc2-d72c9313cd2a remains on record. Existing reference validation and leakage decisions were reconfirmed without inference.

The active packet became synthetic-golden-v1 at UTC freeze time 2026-12-08T18:43:20.669567Z. The 79 changes were confined to reviewed statuses (50 labels, 24 queries and five groups). A structural comparison verified all other values. The immediate pre-freeze packet is preserved under history/phase5b-pre-freeze/.

| Scored input | Pre-freeze SHA-256 | Frozen SHA-256 |
| --- | --- | --- |
| feedback.csv | `06a3f9aab22c37c6d08c534133ae888595c7f3fe5ba033b59bd1d2858455d397` | `06a3f9aab22c37c6d08c534133ae888595c7f3fe5ba033b59bd1d2858455d397` |
| labels.json | `a9f5890bd15d7438107f6a0021ed4bc34c102613b8292665d1100cea7b51debd` | `fdc22f7e158404efa9f686f62df17075f2301179d2d837c81ec6311a85d6a3e7` |
| queries.json | `9cf8f828346372d2635ebe56ae49444c85112ac9df44fedd0e58ff44826107e6` | `679e6df430e378bc8a72893c29254142f208fab08fb8a93318a7847f0bbf52f0` |
| groups.json | `684f8d187c1d8713cc974da424b057ad2705a7c15776dd755cb33ef793d791ae` | `4439c4ad3756ca2b04e4eaefb062e770d4035af1495d51fc99e49319b259c8bb` |

The loader accepted the proposed packet in isolation and the active packet after publication. Phase 5C inference and scoring require separate explicit approval.
