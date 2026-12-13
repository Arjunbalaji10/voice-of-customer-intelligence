"""Merge validated canonical rows using the original pre-redaction text keys."""
import csv
from io import BytesIO, StringIO
from engine.etl.feedback import COLUMNS
from engine.ingestion.csv_import import ingest_csv, InvalidCSV, MAX_BYTES, MAX_ROWS


def merge(previous, previous_import, batch):
    old = ingest_csv(BytesIO(previous), source_id="normalized-upload")
    if old.counts()["rejected"] or old.counts()["duplicate"]:
        raise InvalidCSV("PREVIOUS_CANONICAL_INVALID")
    old_rows = list(csv.DictReader(StringIO(previous.decode("utf-8"))))
    keys = dict(previous_import.get("deduplication_keys", {}))
    if set(keys) != {row["external_record_id"] for row in old_rows} or len(set(keys.values())) != len(keys):
        raise InvalidCSV("PREVIOUS_DEDUPLICATION_METADATA_REQUIRED_START_NEW")
    by_key = {key: identity for identity, key in keys.items()}
    redirects = {}; additions = []
    for row in csv.DictReader(StringIO(batch.engine_csv.decode("utf-8"))):
        identity = row["external_record_id"]; key = batch.deduplication_keys[identity]
        if key in by_key:
            redirects[identity] = by_key[key]
        else:
            if identity in keys:
                raise InvalidCSV("CANONICAL_ID_COLLISION")
            if len(old_rows) + len(additions) >= MAX_ROWS:
                raise InvalidCSV("AGGREGATE_ROWS_LIMIT")
            additions.append(row); keys[identity] = key; by_key[key] = identity
    outcomes = []
    for outcome in batch.outcomes:
        item = dict(outcome)
        identity = item.get("record_id") or item.get("duplicate_of")
        if identity in redirects:
            if item["status"] == "accepted":
                item.pop("record_id"); item["status"] = "duplicate"
            item["duplicate_of"] = redirects[identity]
        outcomes.append(item)
    provenance = [dict(p) for p in previous_import["provenance"]]
    next_import = max((p.get("import_number", 1) for p in provenance), default=0) + 1
    for p in batch.provenance:
        provenance.append(dict(p, record_id=redirects.get(p["record_id"], p["record_id"]), import_number=next_import))
    output = StringIO(newline=""); writer = csv.DictWriter(output, fieldnames=sorted(COLUMNS), lineterminator="\n")
    writer.writeheader(); writer.writerows([*old_rows, *additions]); encoded = output.getvalue().encode("utf-8")
    if len(encoded) > MAX_BYTES:
        raise InvalidCSV("NORMALIZED_BYTES_LIMIT")
    checked = ingest_csv(BytesIO(encoded), source_id="normalized-upload")
    if checked.counts()["inserted"] != len(old_rows) + len(additions):
        raise InvalidCSV("COMBINED_CONTRACT_FAILED")
    counts = {"uploaded": len(outcomes), **{s: sum(o["status"] == s for o in outcomes) for s in ("accepted", "duplicate", "rejected")}}
    return encoded, counts, outcomes, provenance, keys, len(old_rows)
