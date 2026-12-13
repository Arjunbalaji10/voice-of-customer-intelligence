"""Private, reproducible Task 14C extraction; no inference or network calls."""
import csv
import gzip
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

from engine.discovery.customer_research import SERVICES, PATTERNS, repeat_state

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts/research/task14c-20261212"
LABELS = {
    "conduct": ("Unprofessional conduct", "Service delivery", "Prototype a professional conduct incident and escalation flow", "Confirmed conduct incidents per 100 completed services"),
    "scheduling": ("Appointment reliability failures", "Scheduling and arrival", "Test slot confirmation, change consent and replacement recovery", "Provider cancellations and missed arrivals per 100 confirmed appointments"),
    "quality": ("Service quality and repeat-work problems", "Service delivery and aftercare", "Test completion checklists and evidence-backed rework requests", "Validated rework requests per 100 completed services"),
    "pricing": ("Pricing transparency concerns", "Quotation and payment", "Test itemized estimates and explicit approval of price changes", "Unapproved price-change disputes per 100 paid services"),
    "booking": ("Booking experience failures", "Booking", "Prototype recoverable booking states and visible confirmations", "Successful confirmed bookings divided by eligible booking attempts"),
    "support": ("Customer support access and resolution failures", "Support and recovery", "Test human escalation with a persistent case timeline", "Median time to first human response for eligible escalations"),
    "refund": ("Refund recovery problems", "Refund and recovery", "Prototype refund eligibility explanations and status tracking", "Median days from approved refund to settlement"),
}
# Manually reviewed exact records; a purposive sample, not exhaustive feature mining.
FEATURES = [
 ("replacement", "Replacement professional after provider cancellation", "3827fa2cc30ca63c3ed6af7962968e60f5b1f16a3426da791f3bee1bcf6da22a"),
 ("contact", "Reliable alternative contact methods", "7445bf26ed63fdc071804f1472467ea9c5ebcb2845085791eb14985e6a60ba9c"),
 ("professional_choice", "Choose a massage therapist", "459333c152b80a3fae5e16bed6614a946d6a3da33c532c570369b926410db98f"),
 ("service_coverage", "Expand kitchen cleaning options", "cc9d21356041555433814cca8624460961d70d1c1de4a89e82fc97410983d304"),
 ("human_support", "Provide a customer support phone number", "2d37610397cf0afb8ae4e31d099978c7787c21eea1977b02c432ae8169d01fbe"),
 ("human_support", "Provide customer support call or chat", "c0dbab227b8db9ea149fb3a78af41b728c7bde12712e3261b68be35fd87c3879"),
 ("service_information", "Restore service suitability information", "25184b84da3160e6e96dbf83de93fc45ef3cb5c8d1ecadcb89e60acbcee8e66b"),
 ("professional_choice", "Choose the service professional", "dfc0193cf53c41ff35d5782fe693f7be1b5ff24587f07f54a4de13d11acf48b1"),
 ("combined_booking", "Book haircut and hair color together", "dfc0193cf53c41ff35d5782fe693f7be1b5ff24587f07f54a4de13d11acf48b1"),
 ("booking_visibility", "Show scheduled bookings on the home page", "b72d69a413e978d036f40a650cacc663dc7570d05c63adb538c68aac3fb7a033"),
 ("service_expansion", "Offer car, bike and scooter repairs", "9200fd79624cb327781fa9913932d6cc4f6ca31a2507946e5bba3cefc4602e49"),
]

def read_snapshot():
    source = ROOT / ".cache/discovery/analysis.bin"
    blob = source.read_bytes()
    end = blob.index(b"\n")
    header = json.loads(blob[:end])
    assert header["version"] == 1 and len(header["sizes"]) == 3
    offset = end + 1
    parts = []
    for size, digest in zip(header["sizes"], header["hashes"], strict=True):
        part = blob[offset:offset + size]
        assert len(part) == size and hashlib.sha256(part).hexdigest() == digest
        parts.append(part)
        offset += size
    assert offset == len(blob)
    full, compact = json.loads(gzip.decompress(parts[1])), json.loads(parts[2])
    r = full["report"]
    assert r["analysis"]["status"] == "succeeded"
    assert r["discovery"]["snapshot_id"] == compact["report"]["discovery"]["snapshot_id"]
    assert r["scope"]["file_hash"] == hashlib.sha256(parts[0]).hexdigest()
    return full, compact, {"file": str(source.relative_to(ROOT)), "sha256": hashlib.sha256(blob).hexdigest(), "snapshot_id": r["discovery"]["snapshot_id"], "completed_at": compact["local_measurements"]["completed_at"]}

def main(output_directory=None):
    global OUT
    if output_directory:
        candidate=Path(output_directory).resolve()
        assert candidate.is_relative_to((ROOT/"artifacts/research").resolve()), "Research output must remain private under artifacts/research"
        OUT=candidate
    full, compact, lineage = read_snapshot()
    r, imported = full["report"], compact["import"]
    records = {item["record_id"]: item for item in r["analysis"]["records"]}
    assert len(records) == len(r["analysis"]["records"])
    n = len(records)
    provenance = defaultdict(list)
    for item in full["import"]["provenance"]:
        assert item["engine_record_id"] in records
        provenance[item["engine_record_id"]].append(item)
    services = {rid: [k for k, pattern in SERVICES.items() if re.search(pattern, item["model_input"], re.I)] or ["Unknown"] for rid, item in records.items()}
    def ids_for(topic):
        return {rid for rid, item in records.items() if item["complaints"]["aspects"] and topic in item["complaints"]["topic_ids"]}
    complaint_ids = {rid for rid,item in records.items() if item["complaints"]["aspects"]}
    def share(count):
        return round(count / n * 100, 6)
    def links(rid):
        return sorted({p["source_reference"] for p in provenance[rid] if isinstance(p.get("source_reference"), str) and p["source_reference"].startswith(("http://", "https://"))})
    def sources(rid):
        return sorted({p["source"] for p in provenance[rid]})
    def original(rid):
        return records[rid].get("original_feedback", records[rid]["model_input"])
    problems, all_evidence = [], set()
    clusters = r["discovery"]["clusters"]
    for topic, (label, stage, opportunity, metric) in LABELS.items():
        associated = [c for c in clusters if c["topic_id"] == topic]
        members = set().union(*(set(c["record_ids"]) for c in associated))
        supported = ids_for(topic)
        for c in associated:
            assert set(c["record_ids"]) <= records.keys()
            assert c["frequency"] == len(set(c["record_ids"]))
            assert c["complaint_count"] == len(set(c["record_ids"]) & supported)
        cluster_supported = members & supported
        evidence_ids = sorted(supported)
        examples = list(dict.fromkeys(e["record_id"] for c in associated for e in c["representative_feedback"] if e["record_id"] in supported))[:6]
        examples = examples or evidence_ids[:3]
        all_evidence.update(evidence_ids)
        breakdown = Counter(category for rid in supported for category in services[rid])
        problems.append({"problem_id": topic, "problem_statement": label, "supporting_record_count": len(supported), "corpus_share_pct": share(len(supported)), "complaint_corpus_share_pct": round(len(supported)/len(complaint_ids)*100,6), "denominator": n, "count_basis": "Unique existing classified complaint records, deduplicated within topic; topics overlap", "related_cluster_feedback_count": len(members), "cluster_covered_complaint_count": len(cluster_supported), "unclustered_complaint_count": len(supported-cluster_supported), "cluster_ids": [c["cluster_id"] for c in associated], "service_categories": dict(breakdown), "journey_stage": stage, "journey_stage_status": "analyst mapping of existing issue topic; not individually verified for every record", "supporting_evidence_ids": evidence_ids, "example_evidence_ids": examples, "original_supporting_feedback": [{"record_id": rid, "original_feedback": original(rid), "source_links": links(rid)} for rid in examples], "potential_product_opportunity": opportunity, "opportunity_status": "inferred experiment; not an observed feature request", "proposed_success_metric": metric, "metric_status": "proposed; baseline and target unavailable"})
    problems.sort(key=lambda p: -p["supporting_record_count"])
    mapped_ids=set().union(*(set(p["supporting_evidence_ids"]) for p in problems))
    unmapped_ids=sorted(complaint_ids-mapped_ids)
    all_evidence.update(complaint_ids)
    problem_coverage={"unique_mapped_complaint_records":len(mapped_ids),"unmapped_complaint_records":len(unmapped_ids),"topic_assignments":sum(p["supporting_record_count"] for p in problems),"additional_overlapping_assignments":sum(p["supporting_record_count"] for p in problems)-len(mapped_ids),"all_complaint_records":len(complaint_ids)}
    research = r["customer_research"]
    needs = []
    for key in ("expectations", "needs"):
        q = next(q for q in research["questions"] if q["key"] == key)
        matched = sorted(rid for rid,item in records.items() if re.search(PATTERNS[key], item["model_input"], re.I))
        assert len(matched) == q["supporting_records"]
        all_evidence.update(matched)
        needs.append({"need_id": key, "research_question": q["question"], "observed_finding": q["summary"], "supporting_record_count": len(matched), "corpus_share_pct": share(len(matched)), "evidence_ids": matched, "example_evidence_ids": [e["record_id"] for e in q["evidence"]], "interpretation": "Existing broad phrase-coded research signal; not a verified homogeneous need or feature-demand estimate", "inferred_opportunity": q["opportunity"], "human_validation_required": True})
    feature_rows = []
    for index,(group,request,rid) in enumerate(FEATURES,1):
        assert rid in records
        all_evidence.add(rid)
        feature_rows.append({"feature_request_id": f"FR{index:02}", "request_group": group, "explicit_request": request, "supporting_record_count": 1, "record_id": rid, "service_categories": services[rid], "original_feedback": original(rid), "source_links": links(rid), "method": "Analyst-reviewed explicit request, purposive sample; one record can request multiple features", "exhaustive": False})
    for group in dict.fromkeys(x["request_group"] for x in feature_rows):
        selected=[x for x in feature_rows if x["request_group"]==group]
        ids=sorted({x["record_id"] for x in selected})
        needs.append({"need_id":"explicit-"+group,"research_question":"Which capability did these reviewers explicitly request?","observed_finding":"; ".join(x["explicit_request"] for x in selected),"supporting_record_count":len(ids),"corpus_share_pct":share(len(ids)),"evidence_ids":ids,"example_evidence_ids":ids,"interpretation":"Observed requested capability in the reviewed sample; not an exhaustive need prevalence estimate or inferred motivation","inferred_opportunity":"Interview requesters to validate the workflow before MVP prioritization","human_validation_required":True})
    root = r["discovery"]["root_cause"]
    for issue in root["issues"]:
        for factor in issue["factors"]:
            for e in factor["evidence"]:
                assert e["record_id"] in records
                assert records[e["record_id"]]["model_input"][e["start"]:e["end"]] == e["quote"]
                all_evidence.add(e["record_id"])
    for q in research["questions"]:
        for e in q["evidence"]:
            assert e["record_id"] in records
            assert original(e["record_id"]).startswith(e["original_quote"])
            all_evidence.add(e["record_id"])
    recommendations = []
    for c in clusters:
        if c["recommendation"]:
            ids = c["recommendation"]["evidence_record_ids"]
            assert set(ids) <= records.keys()
            all_evidence.update(ids)
            recommendations.append({"cluster_id": c["cluster_id"], "topic_id": c["topic_id"], **c["recommendation"], "status": "existing deterministic recommendation; human review required"})
    opportunities = [{"opportunity_id": "OP-"+p["problem_id"], "problem_id": p["problem_id"], "opportunity": p["potential_product_opportunity"], "supporting_record_count": p["supporting_record_count"], "evidence_ids": p["supporting_evidence_ids"], "proposed_success_metric": p["proposed_success_metric"], "status": "analyst-inferred MVP hypothesis; not measured impact", "next_validation": "Review incident evidence and interview customers with permission before testing a prototype", "financial_impact": None, "baseline": None, "target": None} for p in problems]
    evidence = [{"record_id": rid, "problem_ids": [p["problem_id"] for p in problems if rid in p["supporting_evidence_ids"]], "service_categories": services[rid], "sources": sources(rid), "source_links": links(rid), "source_link_scope": "Saved source reference; may identify an app/listing/thread rather than the exact review. Not live-verified", "source_record_ids": sorted({p["record_id"] for p in provenance[rid] if p.get("record_id")}), "original_feedback": original(rid), "model_input_redacted": records[rid]["model_input"], "recorded_date": records[rid].get("review_date"), "authorization_status": "existing private academic snapshot; user-declared source rights independently unverified", "private": True} for rid in sorted(all_evidence)]
    source_counts = Counter(source for rid in records for source in sources(rid))
    assert dict(source_counts) == imported["source_breakdown"]
    assert sum(r["analysis"]["sentiment_counts"].values()) == n
    assert imported["counts"]["accepted"] == n
    assert imported["counts"]["uploaded"] == sum(imported["counts"][k] for k in ("accepted","rejected","duplicate"))
    assert sum(imported["filter_reasons"].values()) == imported["counts"]["rejected"]
    assert len(complaint_ids) == compact["report"]["analysis"]["complaint_count"]
    service_problems = [{"service_category": s, "service_denominator": sum(s in values for values in services.values()), "problem_id": p["problem_id"], "supporting_record_count": count, "share_of_service_records_pct": round(count / sum(s in values for values in services.values())*100,6)} for p in problems for s,count in p["service_categories"].items()]
    limitations = list(dict.fromkeys([*research["limitations"], *r.get("dataset",{}).get("limitations",[]), "All counts are records, not verified unique customers. Topic and service categories overlap; do not sum category counts.", "Existing model classifications can miss clear complaints or misclassify sentiment; no classifications were changed.", "Needs and expectations use broad existing phrase coding; feature requests are a small reviewed sample, not exhaustive prevalence.", "Journey-stage mappings and MVP opportunities are analyst interpretations, not measured behavioral outcomes.", "Original review evidence is private; no independent source-rights verification or live URL checks were performed.", "Root-cause hypotheses are unavailable when the existing evidence threshold is not met; no causal explanations were invented.", "No financial impact, actual churn, retention, conversion baseline or success targets can be established from these data."]))
    trends = [{"cluster_id": c["cluster_id"], "topic_id": c["topic_id"], "complaint_count": c["complaint_count"], "recurring_rule_met": c["complaint_count"]>=3, "trend": c["trend"]} for c in clusters]
    validation = {"passed": True, "checks": ["bundle part hashes and exact size", "normalized hash and matching compact/full snapshot", "unique record IDs and existing references", "cluster memberships, frequency and complaint counts", "import reconciliation and rejection totals", "source denominators", "sentiment and complaint totals", "research phrase-match counts", "original research excerpt equality", "root factor spans", "aggregate presentation contains no reviews, record IDs or URLs"], "analyzed_records": n, "unique_complaint_records": len(complaint_ids), "unique_private_evidence_records": len(evidence), "reviewed_feature_request_rows": len(feature_rows), "unique_feature_request_records": len({x["record_id"] for x in feature_rows})}
    report = {"schema_version": "task14c-research-v1", "privacy": "PRIVATE: contains original review-level evidence; do not publish", "lineage": lineage, "method": "Read-only extraction of validated saved results; no Discovery Engine rerun", "counts": imported["counts"], "sentiment_counts": r["analysis"]["sentiment_counts"], "source_distribution": dict(source_counts), "rejection_reasons": imported["filter_reasons"], "major_customer_problems": problems, "unique_complaint_records": len(complaint_ids), "service_wise_problems": service_problems, "journey_friction": [{"problem_id": p["problem_id"], "stage": p["journey_stage"], "status": p["journey_stage_status"], "count": p["supporting_record_count"]} for p in problems], "customer_needs": needs, "feature_requests": feature_rows, "customer_research": research, "recurring_and_emerging": {"windows": r["discovery"].get("windows"), "clusters": trends, "limitations": "Stored eligible-date windows and cluster trend rules only; no population trend claim"}, "root_cause_analysis": root, "product_opportunities": opportunities, "business_recommendations": recommendations, "research_evidence": evidence, "limitations": limitations, "validation": validation}
    aggregate_problems = [{k:p[k] for k in ("problem_id","problem_statement","supporting_record_count","corpus_share_pct","complaint_corpus_share_pct","service_categories","journey_stage","journey_stage_status","potential_product_opportunity","opportunity_status","proposed_success_metric","metric_status")} for p in problems]
    presentation = {"schema_version":"task14c-presentation-v1", "privacy":"Aggregate only; source permissions and research limitations still apply", "snapshot_id":lineage["snapshot_id"], "counts":imported["counts"], "sentiment_counts":r["analysis"]["sentiment_counts"], "sources":dict(source_counts), "major_problems":aggregate_problems, "unique_complaint_records":len(complaint_ids), "non_additive_categories":True, "service_wise_problems":service_problems, "research_signals":[{k:x[k] for k in ("need_id","supporting_record_count","corpus_share_pct","interpretation")} for x in needs], "reviewed_feature_request_sample":dict(Counter(x["request_group"] for x in feature_rows)), "feature_request_sample_unique_records":validation["unique_feature_request_records"], "feature_sample_not_exhaustive":True, "recurring_clusters":sum(c["complaint_count"]>=3 for c in clusters), "emerging_candidates":sum(bool(c["trend"]["emerging_candidate"]) for c in clusters), "root_cause_investigation_issues":len(root["issues"]), "supported_root_cause_hypotheses":sum(len(i["hypotheses"]) for i in root["issues"]), "limitations":limitations}
    report["problem_coverage"]=problem_coverage
    report["unmapped_complaint_evidence_ids"]=unmapped_ids
    report["evidence_coverage"]={"private_evidence_records":len(evidence),"with_saved_source_links":sum(bool(e["source_links"]) for e in evidence),"without_saved_source_links":sum(not e["source_links"] for e in evidence),"links_live_verified":False,"originals_status":"Exact original_feedback from saved private snapshot; CSV formula escaping may prefix an apostrophe"}
    presentation["problem_coverage"]=problem_coverage
    presentation["evidence_coverage"]={k:v for k,v in report["evidence_coverage"].items() if k!="originals_status"}
    def keys(value):
        if isinstance(value,dict):
            for k,v in value.items():
                assert k not in {"record_id","record_ids","evidence_ids","supporting_evidence_ids","original_feedback","quote","source_links","source_reference"}
                keys(v)
        elif isinstance(value,list):
            for v in value: keys(v)
        elif isinstance(value,str):
            assert not value.startswith(("http://","https://"))
    keys(presentation)
    expected_files={"customer_intelligence_report.json","customer_pain_points.csv","customer_needs.csv","feature_requests.csv","product_opportunities.csv","research_evidence.csv","executive_research_summary.md","presentation_data.json"}
    if OUT.exists():
        assert set(p.name for p in OUT.iterdir())==expected_files, "Output directory contains unexpected files; refusing replacement"
    OUT.mkdir(parents=True,exist_ok=True)
    def write_json(name,value):
        (OUT/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    def write_csv(name,rows,columns):
        with (OUT/name).open("w",encoding="utf-8-sig",newline="") as f:
            writer=csv.DictWriter(f,fieldnames=columns);writer.writeheader()
            for row in rows:
                values={k:json.dumps(row.get(k),ensure_ascii=False) if isinstance(row.get(k),(dict,list)) else row.get(k) for k in columns}
                # Protect spreadsheet users while keeping exact originals in JSON.
                values={k:("'"+v if isinstance(v,str) and v.lstrip().startswith(("=","+","-","@")) else v) for k,v in values.items()}
                writer.writerow(values)
        with (OUT/name).open(encoding="utf-8-sig",newline="") as f: assert len(list(csv.DictReader(f)))==len(rows)
    write_json("customer_intelligence_report.json",report)
    write_csv("customer_pain_points.csv",problems,["problem_id","problem_statement","supporting_record_count","corpus_share_pct","complaint_corpus_share_pct","count_basis","related_cluster_feedback_count","cluster_covered_complaint_count","unclustered_complaint_count","service_categories","journey_stage","journey_stage_status","supporting_evidence_ids","example_evidence_ids","potential_product_opportunity","proposed_success_metric","metric_status"])
    write_csv("customer_needs.csv",needs,list(needs[0]))
    write_csv("feature_requests.csv",feature_rows,list(feature_rows[0]))
    write_csv("product_opportunities.csv",opportunities,list(opportunities[0]))
    write_csv("research_evidence.csv",evidence,list(evidence[0]))
    write_json("presentation_data.json",presentation)
    summary = ["# Executive customer research summary", "", "Aggregate-only summary. Original reviews and record references remain in the private research files.", "", f"Snapshot: {lineage['snapshot_id']}. Completed: {lineage['completed_at']}.", "", f"{n:,} analyzed records from {imported['counts']['uploaded']:,} inputs; {len(complaint_ids):,} records have extracted complaints. These are feedback records, not unique customers.", "", "| Observed model-coded problem | Unique records | Share of analyzed corpus |", "| --- | ---: | ---: |"]
    summary += [f"| {p['problem_statement']} | {p['supporting_record_count']:,} | {p['corpus_share_pct']:.2f}% |" for p in problems]
    summary += ["", "Counts are deduplicated within topics. Topics and service mentions overlap; do not add category counts.", "", "## Product experiments (inferred, not observed outcomes)", ""]+[f"- {p['potential_product_opportunity']}. Proposed metric: {p['proposed_success_metric']}. No baseline or target is available." for p in problems]
    summary += ["", "## Research evidence and coverage", "", f"Existing phrase coding found {needs[0]['supporting_record_count']:,} expectation-related and {needs[1]['supporting_record_count']:,} unmet-need-related records. These broad signals do not establish homogeneous needs.", f"The reviewed feature-request sample includes {len(feature_rows)} requests from {validation['unique_feature_request_records']} records; it is not exhaustive.", f"{presentation['recurring_clusters']} clusters meet the existing recurring rule; {presentation['emerging_candidates']} emerging candidates. {len(root['issues'])} investigation issues; {presentation['supported_root_cause_hypotheses']} supported causal hypotheses. No causal claim is warranted.", "", "Source coverage: "+", ".join(f"{k}: {v:,}" for k,v in source_counts.items())+".", "", "## Limitations", ""]+["- "+x for x in limitations]
    summary += ["",f"Problem coverage: {len(mapped_ids):,} distinct complaint records map to the seven reported topics; {len(unmapped_ids)} complaint records remain unmapped. There are {problem_coverage['additional_overlapping_assignments']} additional topic assignments caused by overlapping records; they are not additional complaints.",f"Private evidence coverage: {len(evidence):,} records; {report['evidence_coverage']['without_saved_source_links']} have no saved source URL. Missing URLs remain absent."]
    (OUT/"executive_research_summary.md").write_text("\n".join(summary)+"\n",encoding="utf-8")
    # Reload deliverables and validate cross-file references after serialization.
    saved=json.loads((OUT/"customer_intelligence_report.json").read_text(encoding="utf-8"))
    exported_ids={e["record_id"] for e in saved["research_evidence"]}
    for p in saved["major_customer_problems"]: assert set(p["supporting_evidence_ids"])<=exported_ids and len(p["supporting_evidence_ids"])==p["supporting_record_count"]
    for need in saved["customer_needs"]: assert set(need["evidence_ids"])<=exported_ids and len(set(need["evidence_ids"]))==need["supporting_record_count"]
    for feature in saved["feature_requests"]: assert feature["record_id"] in exported_ids and feature["original_feedback"]==original(feature["record_id"])
    for item in saved["research_evidence"]:
        assert item["original_feedback"]==original(item["record_id"])
        assert set(item["source_links"])<=set(links(item["record_id"]))
    assert len(mapped_ids)+len(unmapped_ids)==len(complaint_ids)
    keys(json.loads((OUT/"presentation_data.json").read_text(encoding="utf-8")))
    assert len(list(OUT.iterdir()))==8
    print(json.dumps({"directory":str(OUT),"snapshot":lineage["snapshot_id"],"problems":[{k:p[k] for k in ("problem_id","supporting_record_count","corpus_share_pct")} for p in problems],"validation":validation,"hypotheses":presentation["supported_root_cause_hypotheses"],"emerging":presentation["emerging_candidates"]},indent=2))

if __name__ == "__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--output")
    main(parser.parse_args().output)
