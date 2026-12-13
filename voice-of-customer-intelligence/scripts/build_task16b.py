"""Saved snapshot aggregation and separately versioned analyst adjudication."""
import csv,hashlib,io,json,re,sys
from pathlib import Path
from scripts.extract_customer_intelligence import ROOT,read_snapshot
from engine.discovery.descriptive import aggregate
sys.path.insert(0,str(ROOT.parent/"UrbanCompany-Feedback-Collector/scripts"))
from service_normalization import filter_service,SERVICE,JOURNEY,EXPERIENCE,EXCLUSIONS
from engine.etl.feedback import normalize_text,redact_model_input

def main():
    full,compact,lineage=read_snapshot()
    blob=(ROOT/lineage["file"]).read_bytes();end=blob.index(b"\n");header=json.loads(blob[:end]);normalized=blob[end+1:end+1+header["sizes"][0]]
    metadata={hashlib.sha256(("normalized-upload:external:"+row["external_record_id"]).encode()).hexdigest():row for row in csv.DictReader(io.StringIO(normalized.decode("utf-8-sig")))}
    records=full["report"]["analysis"]["records"]
    assert set(r["record_id"] for r in records)<=metadata.keys()
    analytics=aggregate(records,metadata,full["import"]["provenance"])
    analytics["unmapped_complaint_records"]=len({r["record_id"] for r in records if r["complaints"]["aspects"] and not (set(r["complaints"]["topic_ids"])-{"unknown"})})
    analytics.update({"schema_version":"task16b-descriptive-v1","snapshot_id":lineage["snapshot_id"],"lineage":lineage,"method":"Deterministic aggregation of existing classifications and preserved normalized metadata; no new inference","classification_qualification":"Exploratory model-coded sentiment and complaints; trends are review composition, not changes in business performance","validation":{"passed":True,"normalized_rows_matched":len(records)}})
    out=ROOT/"artifacts/research/task16b";out.mkdir(parents=True,exist_ok=True)
    (out/"descriptive_analytics.json").write_text(json.dumps(analytics,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    audit=json.loads((ROOT/"artifacts/research/task16a-validation/analytical_audit.json").read_text(encoding="utf-8"))
    assert audit["snapshot"]["snapshot_id"]==lineage["snapshot_id"],"Audit belongs to a different snapshot"
    corrections=[]
    for sample in audit["rejection_samples"]:
        if not sample.get("review_finding"):continue
        unresolved=sample["file"]=="kaggle.csv" and sample["row"]==1
        assert any(o["file"]==sample["file"] and o["row"]==sample["row"] and o["reason"]==sample["reason"] for o in full["import"]["outcomes"])
        text=redact_model_input(normalize_text(sample["original_text"]))
        status,reason=filter_service(text,sample["source"]=="google_play")
        assert reason==sample["reason"]
        mechanism={"status":status,"reason":reason,"service_expression_matched":bool(SERVICE.search(text)),"journey_expression_matched":bool(JOURNEY.search(text)),"experience_expression_matched":bool(EXPERIENCE.search(text)),"known_service_context":sample["source"]=="google_play","excluded_phrase_matches":{key:re.findall(pattern,text,re.I) for key,pattern in EXCLUSIONS.items() if re.search(pattern,text,re.I)}}
        corrections.append({**sample,"adjudication":"General negative opinion about technicians; insufficient specific incident context" if unresolved else "Text describes an apparent customer service experience; customer identity and allegations remain unverified","disposition":"Remain uncertain; no reinclusion" if unresolved else "Eligible for a separately reviewed research supplement; not automatically re-imported","confirmed_filter_mechanism":mechanism,"baseline_included":False,"analyst_supplement_included":not unresolved})
    assert len(corrections)==8
    accepted=sum(c["analyst_supplement_included"] for c in corrections)
    assert accepted==7 and len(corrections)-accepted==1
    supplement={"version":"task16b-human-review-v1","privacy":"PRIVATE original review evidence","baseline_snapshot":lineage,"method":"Analyst adjudication of eight previously flagged development examples, not generalized filtering or model changes","reviewed_corrections":corrections,"differences":{"baseline_analyzed_records":len(records),"reviewed_additional_service_experiences":accepted,"remaining_uncertain":len(corrections)-accepted,"supplement_record_universe":len(records)+accepted,"baseline_sentiment_and_complaint_metrics":"Unchanged; extra reviews have not been model-classified and are not mixed into baseline analytics"},"development_classification_review":audit["development_examples"],"simple_improvement_decision":"Use explicit reviewed overrides for research evidence. Defer generalized vocabulary/negation rules until independent development annotation and regression tests; no new benchmark claims.","proposed_rules_not_applied":["Do not reject an otherwise relevant customer experience merely for incidental salary/coupon terms","Review first-person service-context synonyms before treating missing vocabulary as unrelated","Preserve mixed product/service text for manual sentence-level review"]}
    (out/"reviewed_research_supplement.json").write_text(json.dumps(supplement,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"snapshot":lineage["snapshot_id"],"rating":analytics["rating"],"months":len(analytics["monthly"]["rows"]),"missing_month":analytics["monthly"]["missing_month_records"],"source":analytics["source"],"corrections":len(corrections)},ensure_ascii=True))

if __name__=="__main__":main()
