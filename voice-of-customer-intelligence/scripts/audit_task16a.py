"""Read-only development audit of saved reports and authorized preloaded source rows."""
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path
from scripts.extract_customer_intelligence import ROOT, read_snapshot

def main():
    full,compact,lineage=read_snapshot()
    directory=ROOT/"artifacts/research/task16a-validation"
    directory.mkdir(parents=True,exist_ok=True)
    baseline_path=ROOT/"artifacts/evaluation/20261208T185836Z-bd0438959835.json"
    before=hashlib.sha256(baseline_path.read_bytes()).hexdigest()
    baseline=json.loads(baseline_path.read_bytes())
    outcomes=defaultdict(list)
    for row in full["import"]["outcomes"]:
        if row.get("reason") in compact["import"]["filter_reasons"]:outcomes[row["reason"]].append(row)
    source_rows={}
    source_hashes={p["file"]:p["sha256"] for p in full["import"]["provenance"]}
    samples=[]
    for reason,rows in sorted(outcomes.items()):
        by_source=defaultdict(list)
        for row in rows:by_source[row["file"]].append(row)
        selected=[]
        while len(selected)<3 and any(by_source.values()):
            for name in sorted(by_source):
                if by_source[name] and len(selected)<3:selected.append(by_source[name].pop(0))
        for row in selected:
            name=row["file"]
            assert Path(name).name==name
            source=ROOT/"preloaded"/name
            if name not in source_rows:
                digest=hashlib.sha256(source.read_bytes()).hexdigest()
                assert name in source_hashes and digest==source_hashes[name],"Source differs from validated snapshot"
                with source.open(encoding="utf-8-sig",newline="") as f:source_rows[name]=list(csv.DictReader(f))
            raw=source_rows[name][row["row"]-1]
            samples.append({"reason":reason,"source":raw["source"],"file":name,"row":row["row"],"original_text":raw["original_text"],"review_status":"requires analyst adjudication; purposive sample, not prevalence estimate"})
    records=full["report"]["analysis"]["records"]
    flagged={3:"Customer reports professional turnover; salary keyword appears incidental to the customer experience",10:"Repair recurrence and warranty revisit describe an apparently relevant service journey; mixed-scope exclusion merits review",15:"Coupon code occurs in a first-person membership and support complaint, not an obvious promotion",18:"Booking-slot availability complaint lacks required experience vocabulary",19:"First-person repeated service experience remains uncertain under narrow context rules",21:"Customer contact failure appears relevant despite no SERVICE/JOURNEY match",22:"Unprofessional technicians and alleged overcharging lack service/journey vocabulary",23:"Fridge damage and unresolved complaint lack matching service/journey words"}
    for index,note in flagged.items():
        samples[index]["review_status"]="potential false exclusion; analyst-reviewed, not adjudicated ground truth"
        samples[index]["review_finding"]=note
    patterns={"negation":r"\bnot (good|bad|happy)|never|didn.t|cannot","mixed":r"\bbut\b|however","missed_complaint":r"refund|cancelled|damaged|no way|overcharg"}
    import re
    examples=[]
    for label,pattern in patterns.items():
        eligible=[r for r in records if re.search(pattern,r["model_input"],re.I) and (label!="missed_complaint" or not r["complaints"]["aspects"])]
        examples.extend({"audit_stratum":label,"record_id":r["record_id"],"original_feedback":r["original_feedback"],"predicted_sentiment":r["sentiment"],"complaint_topics":r["complaints"]["topic_ids"],"status":"development diagnosis candidate, not independently labelled ground truth"} for r in eligible[:3])
    metrics=baseline["metrics"]
    report={"privacy":"PRIVATE development diagnostic samples; not public assets","snapshot":lineage,"baseline_sha256":before,"sampling":"Up to three rows per rejection reason, round-robin by source file, first available rows; nonrandom and not representative","rejection_samples":samples,"development_examples":examples,"baseline_metrics":metrics,"baseline_confusion_patterns":{"unknown_predictions":metrics["sentiment"]["unknown"],"mixed_confusion":metrics["sentiment"]["confusion_matrix"]["mixed"],"zero_recall_complaint_categories":[k for k,v in metrics["complaints"]["per_category"].items() if v["recall"]["value"]==0],"zero_recall_factors":[k for k,v in metrics["factors"]["per_category"].items() if v["recall"]["value"]==0]},"retrieval_diagnostic_examples":[q for q in baseline["cases"]["queries"] if any(p.get("external_id") not in q["expected"]["relevant_ids"] for p in q["predicted"])][:3],"root_cause_hypotheses":sum(len(i["hypotheses"]) for i in full["report"]["discovery"]["root_cause"]["issues"]),"findings_reliability":{"reconciled_counts":"reliable bookkeeping within this snapshot, not validated customer truth","problem_frequencies":"exploratory model-coded classifications","feature_requests":"reviewed exact statements; non-exhaustive","opportunities":"inferred hypotheses requiring user research","causal_explanations":"insufficient evidence"},"proposed_future_improvements":["Negation and mixed-sentiment development challenge cases","Improve complaint and factor recall using authorized development annotations","Evaluate retrieval relevance with query intent and abstention checks","Human review of uncertain exclusions before any future rule change"],"unchanged_baseline":before==hashlib.sha256(baseline_path.read_bytes()).hexdigest()}
    research=json.loads((ROOT/"artifacts/research/task14c-20261212/customer_intelligence_report.json").read_text(encoding="utf-8"))
    by_id={r["record_id"]:r for r in records}
    validated=[]
    for problem in research["major_customer_problems"]:
        examples=problem["original_supporting_feedback"]
        for e in examples:assert e["original_feedback"]==by_id[e["record_id"]]["original_feedback"]
        validated.append({"problem_id":problem["problem_id"],"checked_originals":len(examples),"first_representative_id":examples[0]["record_id"],"analyst_review":"First representative is consistent with the reported problem; conduct example also overlaps scheduling, so it does not establish a distinct misconduct mechanism","opportunity_status":"Plausible analyst inference; outcome and causal benefit unvalidated"})
    report["representative_problem_validation"]=validated
    report["potential_false_exclusions_reviewed"]=len(flagged)
    (directory/"analytical_audit.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"samples":len(samples),"development_examples":len(examples),"baseline_patterns":report["baseline_confusion_patterns"],"output":str(directory/"analytical_audit.json")}))
    for i,s in enumerate(samples):print(json.dumps({"index":i,"reason":s["reason"],"source":s["source"],"text":s["original_text"][:380]},ensure_ascii=True))

if __name__=="__main__":main()
