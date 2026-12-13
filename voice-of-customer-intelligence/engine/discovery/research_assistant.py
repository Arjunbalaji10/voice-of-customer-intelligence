"""Retrieval-only review inspection. No model construction, training or network access."""
import csv,hashlib,io,json,re,sys
from collections import Counter,defaultdict
from pathlib import Path
from math import log,sqrt
from decimal import Decimal,InvalidOperation
from engine.discovery.retrieval import lexical_terms
from engine.classification.local_model import TOPICS
from engine.classification.context import contextual_complaints,contextual_sentiment
from engine.classification.contracts import ModelInput
from engine.discovery.customer_research import SERVICES
from engine.ingestion.normalize import InputFile,normalize_files,resolve_mapping
from engine.ingestion.local_discovery import content_reference

def vector(text):
    terms=lexical_terms(text,normalize_words=True)
    topic=[len(terms & lexical_terms(spec[1],normalize_words=True)) for spec in TOPICS.values()]
    def norm(v):
        length=sqrt(sum(x*x for x in v));return [x/length for x in v] if length else v
    topic=norm(topic);hashed=[0.0]*64
    for term,n in Counter(terms).items():
        key=int(hashlib.sha256(term.encode()).hexdigest()[:16],16);hashed[key%64]+=(1 if (key//64)%2 else -1)*(1+log(n))
    return norm([.96*x for x in topic]+[.28*x for x in norm(hashed)])

def services(text):return [s for s,p in SERVICES.items() if re.search(p,text,re.I)] or ["Unknown"]
def make_preloaded(full,normalized):
    metadata={hashlib.sha256(("normalized-upload:external:"+r["external_record_id"]).encode()).hexdigest():r for r in csv.DictReader(io.StringIO(normalized.decode("utf-8-sig")))}
    provenance=defaultdict(list)
    for p in full["import"]["provenance"]:provenance[p["engine_record_id"]].append(p)
    rows=[]
    for r in full["report"]["analysis"]["records"]:
        p=provenance[r["record_id"]];m=metadata.get(r["record_id"],{})
        rows.append({"id":r["record_id"],"text":r.get("original_feedback",r["model_input"]),"rating":m.get("rating_value") or None,"rating_scale":[m.get("rating_scale_min"),m.get("rating_scale_max")] if m.get("rating_value") else None,"date":r.get("review_date",{}).get("local"),"date_precision":r.get("review_date",{}).get("precision","unknown"),"services":services(r["model_input"]),"themes":r["complaints"]["topic_ids"],"sentiment":r["sentiment"]["sentiment"],"sources":sorted({x["source"] for x in p}),"urls":sorted({x["source_reference"] for x in p if x.get("source_reference","").startswith(("http://","https://"))}),"dataset":"preloaded","dataset_type":full["report"].get("dataset",{}).get("type","real"),"has_complaint":bool(r["complaints"]["aspects"]),"vector":r["embedding"]})
    return rows

def prepare_upload(directory):
    config=json.loads((directory/"config.json").read_text())
    data=(directory/"input.csv").read_bytes()
    options={k:v for k,v in config.items() if k not in {"dataset"}}
    batch=normalize_files([InputFile(io.BytesIO(data),**options)])
    raw=list(csv.DictReader(io.StringIO(data.decode(config["encoding"]).removeprefix("\ufeff"))))
    mapping=resolve_mapping(list(raw[0]) if raw else [],config.get("mapping",{}))
    canonical=list(csv.DictReader(io.StringIO(batch.engine_csv.decode())))
    by_id={}
    references=defaultdict(list)
    for p in batch.provenance:
        by_id.setdefault(p["record_id"],p);references[p["record_id"]].append(p)
    rows=[]
    for r in canonical:
        rid=r["external_record_id"];p=by_id[rid];item=ModelInput.from_normalized(rid,r["original_text"])
        complaints=contextual_complaints(item);sentiment=contextual_sentiment(item,lambda _: {"sentiment":"unknown","confidence":None})
        urls=set()
        for reference in references[rid]:
            source_url=raw[reference["row"]-1].get(mapping.get("source_url",""),"")
            try:url=content_reference(source_url)
            except ValueError:url=""
            if url:urls.add(url)
        rows.append({"id":rid,"text":item.text,"rating":r.get("rating_value") or None,"rating_scale":[r.get("rating_scale_min"),r.get("rating_scale_max")] if r.get("rating_value") else None,"date":p.get("review_date",{}).get("local"),"date_precision":p.get("review_date",{}).get("precision","unknown"),"services":services(item.text),"themes":complaints["topic_ids"],"sentiment":sentiment["sentiment"],"sources":[config["source"]],"urls":sorted(urls),"dataset":"uploaded","dataset_type":config["dataset"]["type"],"has_complaint":bool(complaints["aspects"]),"vector":vector(item.text)})
    if not rows:raise ValueError("No eligible reviews; check validation rejections")
    return {"rows":rows,"counts":batch.counts(),"outcomes":batch.outcomes,"dataset_type":config["dataset"]["type"],"source":config["source"],"version":hashlib.sha256(data).hexdigest()}

STOP=set("show find review reviews customer customers feedback people experiences experience about tell say says saying problems issues need want give please me search describe urban company uc report reports do does can have had did would why are were they their which where how what with for from the that this and a an to of in on is it be been by at my we our us".split())
NO_SHOW=re.compile(r"no.show|nobody (?:arriv|came|show)|never (?:came|arrived|showed)|did(?:n.t| not) (?:come|arrive|show|turn up)|fail(?:ed)? to (?:arrive|show|turn up)",re.I)
REFUND_DELAY=re.compile(r"\b(?:refund|reimbursement|money back)\b[^.!?;]{0,50}\b(?:pending(?!\s+work)|denied|overdue|delayed|not (?:received|credited|processed)|never (?:arrived|credited))\b|\b(?:no|not received|never received|awaiting|waiting for|no sign of|haven.t received|neither received)\b[^.!?;]{0,40}\b(?:refund|reimbursement|money back)\b",re.I)
CONCEPTS={"scheduling":r"no.show|never (?:came|arrived)|did(?:n.t| not) (?:come|arrive|show)|appointment|cancel|reschedul|late|tardy|punctual|waiting|missed visit", "support":r"support|human|contact|helpline|reach.{0,15}(?:person|agent)|customer care|unanswered", "refund":r"refund|reimburse|money back|repayment", "pricing":r"price|pricing|overcharg|cost|hidden fee|extra charge|bill", "quality":r"quality|rework|damag|broken|faulty|dirty|repair|leak", "conduct":r"conduct|rude|unprofessional|misbehav|abusive|disrespect", "booking":r"booking|checkout|app crash|login|confirmation"}
def search(rows,body):
    scope=body.get("scope","preloaded");filters=body.get("filters",{});query=body["query"].strip();mode=body.get("mode","hybrid");limit=body.get("limit",5)
    query_terms=lexical_terms(query,normalize_words=mode!="keyword")-STOP
    concepts={k for k,p in CONCEPTS.items() if re.search(p,query,re.I)} if mode=="hybrid" else set()
    if mode=="hybrid" and NO_SHOW.search(query):concepts.add("scheduling")
    qv=vector(query);candidates=[];eligible=0
    for r in rows:
        if scope!="both" and r["dataset"]!=scope:continue
        if any(filters.get(key) and filters[key] not in r[field] for key,field in (("source","sources"),("service","services"),("theme","themes"))):continue
        if filters.get("sentiment") and filters["sentiment"]!=r["sentiment"]:continue
        if filters.get("rating"):
            if filters["rating"]=="missing" and r["rating"] is not None:continue
            if filters["rating"]!="missing":
                try:
                    if r["rating"] is None or not Decimal(filters["rating"]).is_finite() or Decimal(str(r["rating"]))!=Decimal(filters["rating"]):continue
                except InvalidOperation:continue
        if filters.get("start") or filters.get("end"):
            if not r.get("date") or r["date_precision"] in {"year","month","unknown"}:continue
            day=r["date"][:10]
            if filters.get("start") and day<filters["start"]:continue
            if filters.get("end") and day>filters["end"]:continue
        eligible+=1;text=r["text"];terms=lexical_terms(text,normalize_words=mode!="keyword")-STOP
        shared=query_terms&terms;coverage=len(shared)/max(1,len(query_terms))
        direct=bool(query and re.search(r"(?<!\w)"+re.escape(query)+r"(?!\w)",text,re.I))
        related=concepts & {k for k,p in CONCEPTS.items() if re.search(p,text,re.I)}
        if mode=="hybrid" and NO_SHOW.search(query) and not (NO_SHOW.search(text) or re.search(r"cancelled|canceled|not (?:come|arriv)|no professional|no technician|not turn up",text,re.I)):continue
        if mode=="hybrid" and "refund" in concepts and re.search(r"delay|pending|overdue|wait|not received|money back",query,re.I) and not REFUND_DELAY.search(text):continue
        if mode=="keyword" and not (direct or (query_terms and query_terms<=terms)):continue
        if mode=="hybrid" and not (direct or (len(shared)>=min(2,len(query_terms)) and shared and coverage>=.4) or related):continue
        if not query_terms and not related:continue
        # Relevance gate precedes cosine ranking. Similarity alone never admits an unrelated review.
        semantic=sum(a*b for a,b in zip(qv,r["vector"])) if len(qv)==len(r["vector"]) else 0
        score=2*int(direct)+coverage+len(related)/max(1,len(concepts))+.15*max(0,semantic)
        candidates.append((score,r))
    candidates.sort(key=lambda v:(-v[0],v[1]["id"]))
    dedup={};duplicates=0
    for score,r in candidates:
        key=" ".join(r["text"].casefold().split())
        if key in dedup:
            prior=dedup[key];prior["datasets"]=sorted(set(prior["datasets"]+[r["dataset"]]));prior["dataset_types"]=sorted(set(prior["dataset_types"]+[r["dataset_type"]]));prior["sources"]=sorted(set(prior["sources"]+r["sources"]));prior["urls"]=sorted(set(prior["urls"]+r["urls"]));duplicates+=1
        else:dedup[key]={k:v for k,v in r.items() if k!="vector"}|{"datasets":[r["dataset"]],"dataset_types":[r["dataset_type"]],"score":round(score,4)}
    return {"reviews":list(dedup.values())[:limit],"matched":len(dedup),"eligible":eligible,"duplicates_removed":duplicates,"method":"Local keyword/concept relevance gating and stored-vector cosine ranking; no generated answers or model training"}

def inspect_existing(rows, body, full):
    # Reuse the saved question calculations and their original selected examples.
    # This is evidence inspection, not a new relevance or classification algorithm.
    key = body.get("research_key")
    question = next((q for q in full["report"]["customer_research"]["questions"] if q["key"] == key), None) if key else None
    ids = body.get("evidence_ids", []) if not question else [e["record_id"] for e in question["evidence"]]
    by_id = {r["id"]:r for r in rows}
    selected = [by_id[rid] for rid in ids if rid in by_id]
    reviews = [{k:v for k,v in r.items() if k != "vector"} | {"datasets":[r["dataset"]], "dataset_types":[r["dataset_type"]], "score":None, "contrasting":bool(question and r["id"] in question.get("contrasting_record_ids",[]))} for r in selected]
    result = {"reviews":reviews[:body["limit"]], "matched":len(reviews), "eligible":len(rows), "duplicates_removed":0, "method":"Original selected examples from the saved research calculation; not semantic ranking or total problem frequency"}
    if question:
        result["aggregate"] = {k:question[k] for k in ("key","question","status","summary","supporting_records","source_coverage","service_categories")}
        result["aggregate"].update(denominator=full["report"]["customer_research"]["analyzed_records"], limitations=full["report"]["customer_research"]["limitations"])
    return result


def main():
    directory=Path(sys.argv[1]);body=json.loads((directory/"input.json").read_text())
    if body.get("action")=="upload":result=prepare_upload(directory)
    else:
        rows=[]
        if (directory/"details.gz").exists():
            from engine.ingestion.storage import unpack
            full=unpack((directory/"details.gz").read_bytes())
            rows+=make_preloaded(full,(directory/"normalized.csv").read_bytes())
        if (directory/"uploaded.json").exists():rows+=json.loads((directory/"uploaded.json").read_text())["rows"]
        if body.get("complaints_only"):
            rows = [r for r in rows if r.get("has_complaint",bool(r["themes"]))]
        if body.get("research_key") or "evidence_ids" in body:
            result=inspect_existing(rows,body,full)
        else:
            result=search(rows,body)
    (directory/"output.json").write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
if __name__=="__main__":main()
