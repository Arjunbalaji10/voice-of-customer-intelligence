"""Offline project-scoped inference and deterministic cosine topic discovery."""
import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
from math import isfinite, sqrt
from pathlib import Path
from time import perf_counter
import tracemalloc

def performance_metrics(start):
    metrics = {"wall_seconds": perf_counter()-start, "peak_traced_mib": tracemalloc.get_traced_memory()[1]/1024**2,
        "measurement_scope": "Python allocations; excludes interpreter, OS and frontend; includes model training and inference"}
    # Windows process peak includes interpreter/native allocations; not machine RAM.
    import sys
    if sys.platform == "win32":
        import ctypes
        from ctypes import wintypes
        class Counters(ctypes.Structure):
            _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD)] + [(name, ctypes.c_size_t) for name in ("PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage", "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]
        counters = Counters(); counters.cb = ctypes.sizeof(counters)
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.GetCurrentProcess.restype = wintypes.HANDLE
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.POINTER(Counters), wintypes.DWORD]
        if psapi.GetProcessMemoryInfo(kernel.GetCurrentProcess(), ctypes.byref(counters), counters.cb):
            metrics["process_peak_working_set_mib"] = counters.PeakWorkingSetSize / 1024**2
    return metrics


from engine.classification.contracts import ModelInput, validate_complaints, validate_sentiment
from engine.classification.local_model import LocalModel, TOPICS, STOP, TOKEN
from engine.classification.pain_points import POLICY as PAIN_POINT_POLICY, extract_pain_points
from engine.etl.feedback import digest
from engine.discovery.root_cause import discover_root_causes
from engine.ingestion.csv_import import ingest_csv, InvalidCSV


def cosine(a, b):
    if len(a) != len(b) or not all(type(x) in (int, float) and isfinite(x) for x in [*a, *b]):
        raise ValueError("EMBEDDING_INVALID")
    return sum(x*y for x, y in zip(a, b))


def discover(records, *, as_of, progress=None):
    if progress: progress("clustering", "processing", 0, len(records))
    # Single project, single model revision per invocation. Deterministic leader
    # clustering bounds memory and work (at most 50 centroids, 71 dimensions).
    groups, outliers = [], []
    for record in sorted(records, key=lambda r: r["record_id"]):
        vector = record["embedding"]
        if not any(vector):
            outliers.append(record["record_id"])
            continue
        scores = [cosine(vector, group["centroid"]) for group in groups]
        best = max(range(len(scores)), key=scores.__getitem__) if scores else None
        if best is not None and scores[best] >= .90:
            group = groups[best]
            group["members"].append(record)
            group["sum"] = [a+b for a, b in zip(group["sum"], vector)]
            norm = sqrt(sum(v*v for v in group["sum"]))
            group["centroid"] = [v/norm for v in group["sum"]]
        elif len(groups) < 50:
            groups.append({"members": [record], "sum": list(vector), "centroid": list(vector)})
        else:
            outliers.append(record["record_id"])
    if progress: progress("clustering", "completed", len(records), len(records))
    if progress: progress("signals_recommendations", "processing", 0, len(groups))
    recent_start, prior_start = as_of - timedelta(days=7), as_of - timedelta(days=35)
    def window(record):
        date = record["source_created_at"]
        if not date:
            return None
        date = datetime.fromisoformat(date)
        return "recent" if recent_start <= date < as_of else "prior" if prior_start <= date < recent_start else None
    denominators = Counter(window(r) for r in records)
    clusters = []
    for group in groups:
        members = group["members"]
        if len(members) < 3:
            outliers.extend(r["record_id"] for r in members)
            continue
        topic_weights = group["centroid"][:len(TOPICS)]
        topic = list(TOPICS)[max(range(len(TOPICS)), key=lambda i: topic_weights[i])] if any(topic_weights) else "unknown"
        complaints = [r for r in members if topic in r["complaints"]["topic_ids"] and r["complaints"]["aspects"]]
        terms = Counter(term for r in complaints or members for term in set(TOKEN.findall(" ".join(a["quote"] for a in r["complaints"]["aspects"]).lower() or r["model_input"].lower())) if term not in STOP and len(term) > 2)
        descriptors = [term for term, n in sorted(terms.items(), key=lambda pair: (-pair[1], pair[0]))[:3]]
        label = (TOPICS[topic][0] if topic in TOPICS else "Unmapped issue") + (": " + ", ".join(descriptors) if descriptors else "")
        counts = Counter(window(r) for r in complaints)
        nr, np = denominators["recent"], denominators["prior"]
        recent_rate = counts["recent"] / nr if nr else None
        prior_rate = counts["prior"] / np if np else None
        eligible = nr >= 20 and np >= 20
        emerging = eligible and counts["recent"] >= 3 and recent_rate >= 2 * prior_rate and recent_rate - prior_rate >= .10
        representatives = sorted(complaints or members, key=lambda r: (-cosine(r["embedding"], group["centroid"]), r["record_id"]))[:3]
        clusters.append({"cluster_id": digest('|'.join(r["record_id"] for r in members))[:16],
            "label": label, "topic_id": topic, "record_ids": [r["record_id"] for r in members],
            "frequency": len(members), "corpus_share": len(members)/len(records),
            "complaint_count": len(complaints), "recurring": len(complaints) >= 3,
            "trend": {"recent_count": counts["recent"], "prior_count": counts["prior"],
                "recent_denominator": nr, "prior_denominator": np, "recent_rate": recent_rate,
                "prior_rate": prior_rate, "emerging_candidate": emerging,
                "status": "comparable_single_source_candidate" if eligible else "insufficient_volume",
                "source_coverage": "single invocation source; channel coverage changes not verified"},
            "recommendation": {"action": TOPICS[topic][2] if topic in TOPICS else "Review the cited recurring issue, identify its service journey, and assign an investigation owner.", "requires_human_review": True,
                "evidence_record_ids": [r["record_id"] for r in complaints[:5]]} if len(complaints) >= 3 else None,
            "representative_feedback": [{"record_id": r["record_id"], "quote": r["model_input"][:300]} for r in representatives]})
    if progress: progress("signals_recommendations", "completed", len(groups), len(groups))
    return {"clusters": sorted(clusters, key=lambda c: (-c["complaint_count"], c["cluster_id"])),
            "outlier_record_ids": outliers, "undated_records": sum(r["source_created_at"] is None for r in records),
            "outside_window_records": sum(r["source_created_at"] is not None and window(r) is None for r in records),
            "windows": {"recent_start": recent_start.isoformat(), "prior_start": prior_start.isoformat(), "end_exclusive": as_of.isoformat()},
            "algorithm": "sorted-leader-cosine-v1", "threshold": .90, "minimum_support": 3,
            "max_clusters": 50, "frequency_scope": "accepted nonduplicate records in this invocation; not population prevalence"}


def run_pipeline(stream, *, source, as_of, model=None, known=None, progress=None, input_byte_limit=None):
    if as_of.tzinfo is None:
        raise ValueError("AS_OF_REQUIRES_TIMEZONE")
    if progress: progress("ingestion", "processing", None, None)
    result = ingest_csv(stream, source_id=source, known=known, byte_limit=input_byte_limit)
    if progress: progress("ingestion", "completed", len(result.outcomes), len(result.outcomes))
    model = model or LocalModel()
    records, errors = [], []
    completed = {"sentiment": 0, "complaints": 0, "embeddings": 0}
    if progress:
        for stage in completed: progress(stage, "processing", 0, len(result.accepted))
    for row in result.accepted:
        record_id = digest(f"{row.identity.source_id}:{row.identity.kind}:{row.identity.key}")
        item = ModelInput.from_normalized(record_id, row.normalized_text)
        try:
            sentiment = validate_sentiment(model.analyze_sentiment(item))
            completed["sentiment"] += 1
            complaints = validate_complaints(model.classify_complaints(item), item, frozenset(TOPICS))
            pain_points = extract_pain_points(item, complaints["aspects"])
            completed["complaints"] += 1
            embedding_input = " ".join(a["quote"] for a in complaints["aspects"]) or item.text
            vector = model.embed(embedding_input)
            if len(vector) != model.metadata()["dimension"] or not all(type(v) in (int, float) and isfinite(v) for v in vector):
                raise ValueError("EMBEDDING_INVALID")
            norm = sqrt(sum(v*v for v in vector))
            if norm and abs(norm-1) > 1e-6:
                raise ValueError("EMBEDDING_INVALID")
            completed["embeddings"] += 1
            if progress and (completed["embeddings"] == 1 or completed["embeddings"] % 100 == 0):
                for stage, count in completed.items(): progress(stage, "processing", count, len(result.accepted))
        except Exception:
            # Never substitute successful synthetic or rule outputs after failure.
            errors.append({"record_id": record_id, "code": "MODEL_PROCESSING_FAILED", "retryable": False})
            continue
        records.append({"record_id": record_id, "input_hash": item.input_hash,
            "normalization_version": item.normalization_version, "redaction_version": item.redaction_version,
            "source_created_at": row.feedback.source_created_at.isoformat() if row.feedback.source_created_at else None,
            "model_input": item.text, "sentiment": sentiment, "complaints": complaints,
            "pain_points": pain_points, "embedding": vector,
            "embedding_input_hash": digest(embedding_input), "embedding_input_policy": "validated-negative-clauses-else-full-v1"})
    if progress:
        for stage, count in completed.items(): progress(stage, "completed" if count == len(result.accepted) else "failed", count, len(result.accepted))
    discovery = discover(records, as_of=as_of, progress=progress)
    discovery["model_revision"] = model.revision.revision
    discovery["configuration_hash"] = digest("sorted-leader-cosine-v1:.90:50:min3:recent7:prior28:min20:ratio2:delta.10")
    discovery["snapshot_id"] = digest(result.file_hash + source + model.revision.revision + as_of.isoformat() + discovery["configuration_hash"] + "|".join(r["record_id"] + r["input_hash"] for r in records))
    if progress: progress("evidence", "processing", None, None)
    discovery["root_cause"] = discover_root_causes(records, discovery)
    if progress: progress("evidence", "completed", len(records), len(records))
    return {"contract_version": "1", "scope": {"source_id": source, "file_hash": result.file_hash},
        "collection": {"status": result.status, "counts": result.counts(),
            "diagnostics": [{"row": r.ordinal, "code": r.code} for r in result.outcomes if r.code]},
        "analysis": {"status": "failed" if errors and not records else "partially_succeeded" if errors else "succeeded",
            "model": model.metadata(), "records": records, "errors": errors,
            "pain_point_evidence_policy": PAIN_POINT_POLICY,
            "sentiment_counts": dict(Counter(r["sentiment"]["sentiment"] for r in records))},
        "discovery": discovery}


def semantic_search(report, query, *, limit=8, complaints_only=False):
    model = LocalModel()
    if report["analysis"]["model"] != model.metadata():
        raise ValueError("EMBEDDING_MODEL_MISMATCH")
    if not 1 <= limit <= 8:
        raise ValueError("SEARCH_LIMIT_INVALID")
    if not isinstance(query, str) or not query.strip() or len(query) > 500:
        raise ValueError("SEARCH_QUERY_INVALID")
    if type(complaints_only) is not bool:
        raise ValueError("SEARCH_FILTER_INVALID")
    records = report["analysis"]["records"]
    if complaints_only:
        records = [r for r in records if r.get("complaints", {}).get("aspects")]
    for record in records:
        embedding = record["embedding"]
        if len(embedding) != model.metadata()["dimension"] or not all(type(v) in (int, float) and isfinite(v) for v in embedding):
            raise ValueError("EMBEDDING_INVALID")
        norm = sqrt(sum(v*v for v in embedding))
        if norm and abs(norm-1) > 1e-6:
            raise ValueError("EMBEDDING_INVALID")
    vector = model.embed(query)
    hits = [{"record_id": r["record_id"], "quote": r["model_input"][:300], "similarity": cosine(vector, r["embedding"])} for r in records]
    return sorted([hit for hit in hits if hit["similarity"] >= .5], key=lambda h: (-h["similarity"], h["record_id"]))[:limit]


def main():
    parser = argparse.ArgumentParser(description="Offline CSV -> validated AI -> discovery dashboard JSON. No network.")
    parser.add_argument("csv", type=Path)
    parser.add_argument("--source", required=True)
    parser.add_argument("--as-of", required=True, help="Timezone-aware exclusive end of trend window")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--query")
    args = parser.parse_args()
    tracemalloc.start()
    start = perf_counter()
    try:
        with args.csv.open("rb") as stream:
            report = run_pipeline(stream, source=args.source, as_of=datetime.fromisoformat(args.as_of))
        if args.query:
            report["search"] = semantic_search(report, args.query)
            report["search_query"] = args.query
        report["performance"] = performance_metrics(start)
        args.output.write_text(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2), encoding="utf-8")
        print(json.dumps({"collection": report["collection"]["counts"], "analysis": report["analysis"]["status"], "clusters": len(report["discovery"]["clusters"]), "performance": report["performance"]}))
        return int(report["analysis"]["status"] != "succeeded" or report["collection"]["status"] == "failed")
    except (OSError, ValueError, InvalidCSV):
        print(json.dumps({"status": "failed", "code": "PIPELINE_INPUT_OR_OUTPUT_INVALID"}))
        return 1
    finally:
        tracemalloc.stop()

if __name__ == "__main__":
    raise SystemExit(main())
