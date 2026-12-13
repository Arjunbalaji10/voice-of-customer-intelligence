"""Deterministic descriptive analytics; no training, inference or external services."""
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
import re
from engine.discovery.customer_research import SERVICES

def rating(row):
    if row.get("rating_value") is None or not str(row.get("rating_value", "")).strip(): return None,"missing"
    try:
        value,low,high=(Decimal(str(row.get(k,""))) for k in ("rating_value","rating_scale_min","rating_scale_max"))
        if not all(x.is_finite() for x in (value,low,high)) or low>=high or not low<=value<=high:return None,"invalid"
        if (low,high)!=(Decimal(1),Decimal(5)) or value!=value.to_integral_value():return None,"incompatible_scale"
        return int(value),"valid"
    except (InvalidOperation,ValueError):return None,"invalid"

def aggregate(records,metadata,provenance):
    assert len({r["record_id"] for r in records})==len(records),"Duplicate analyzed record IDs"
    sources=defaultdict(set)
    for p in provenance:sources[p["engine_record_id"]].add(p["source"])
    groups={key:defaultdict(list) for key in ("theme","service","source","rating_group","month")}
    ratings=Counter();rating_status=Counter();undated=0;complaints=set()
    for record in records:
        rid=record["record_id"]
        value,status=rating(metadata.get(rid,{}));rating_status[status]+=1
        if value is not None:ratings[str(value)]+=1
        rating_group="Missing or unusable" if value is None else "Low (1–2)" if value<=2 else "Middle (3)" if value==3 else "High (4–5)"
        groups["rating_group"][rating_group].append(record)
        topics=set(record["complaints"]["topic_ids"])-{"unknown"} if record["complaints"]["aspects"] else set()
        if record["complaints"]["aspects"]:complaints.add(rid)
        for topic in topics:groups["theme"][topic].append(record)
        for service in [s for s,p in SERVICES.items() if re.search(p,record["model_input"],re.I)] or ["Unknown"]:groups["service"][service].append(record)
        for source in sources[rid] or {"Unknown"}:groups["source"][source].append(record)
        date=record.get("review_date",{})
        local=date.get("local") or ""
        if date.get("precision")!="year" and re.match(r"^\d{4}-(0[1-9]|1[0-2])(?:-|$)",local):groups["month"][local[:7]].append(record)
        else:undated+=1
    def summarize(key,items):
        ids={r["record_id"] for r in items}; complaint_count=len(ids&complaints)
        values=[rating(metadata.get(rid,{}))[0] for rid in ids];values=[v for v in values if v is not None]
        return {"label":key,"records":len(ids),"complaints":complaint_count,"complaint_share_pct":round(complaint_count/len(ids)*100,4) if ids else None,"sentiments":dict(Counter(r["sentiment"]["sentiment"] for r in items)),"average_rating":round(sum(values)/len(values),4) if values else None,"valid_rating_denominator":len(values)}
    n=len(records);valid=sum(ratings.values())
    result={"analyzed_records":n,"unique_complaint_records":len(complaints),"rating":{"average":round(sum(int(k)*v for k,v in ratings.items())/valid,4) if valid else None,"valid_denominator":valid,"distribution":{str(k):ratings[str(k)] for k in range(1,6)},"coverage":{k:rating_status[k] for k in ("valid","missing","invalid","incompatible_scale")},"scale":"Recorded integer 1–5 ratings only; other scales are not silently normalized"},"monthly":{"rows":[summarize(k,v) for k,v in sorted(groups["month"].items())],"missing_month_records":undated,"date_basis":"Recorded local calendar month; year-only and missing dates excluded. No UTC instant or publication completeness assumed."},**{key:[summarize(k,v) for k,v in sorted(groups[key].items())] for key in ("theme","service","source","rating_group")}}
    assert sum(result["rating"]["coverage"].values())==n
    assert sum(r["records"] for r in result["monthly"]["rows"])+undated==n
    assert sum(r["complaints"] for r in result["monthly"]["rows"])<=len(complaints)
    assert sum(r["records"] for r in result["rating_group"])==n
    for key in ("theme","service","source","rating_group"):
        for row in result[key]:assert sum(row["sentiments"].values())==row["records"] and row["complaints"]<=row["records"]
    return result
