"""Private, bounded derived index. Never deserializes executable objects."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from time import perf_counter
from engine.ingestion.limits import RESULT_BYTES, EXPANDED_BYTES
from engine.ingestion.storage import unpack
from engine.discovery.search import validate_snapshot
from engine.discovery.retrieval import SENTENCE, lexical_terms
from engine.classification.local_model import LocalModel


def load_index(archive, cache_directory=None):
    if len(archive) > RESULT_BYTES: raise ValueError("ARCHIVE_LIMIT")
    timings = {}; start = perf_counter()
    root = Path(__file__).resolve().parents[2]
    fingerprint = hashlib.sha256(archive)
    files = [*sorted((root / "engine/classification").glob("*.py")),
             *[root / "engine/discovery" / name for name in ("retrieval_cache.py", "retrieval.py", "search.py")],
             root / "engine/etl/feedback.py", root / "engine/ingestion/storage.py", root / "frontend/capacity.json"]
    fingerprint.update(sys.version.encode())
    for file in files: fingerprint.update(file.read_bytes())
    key = fingerprint.hexdigest()
    directory = Path(cache_directory or root / ".cache/retrieval")
    path = directory / (key + ".index")
    timings["fingerprint_ms"] = (perf_counter() - start) * 1000
    model = LocalModel()
    start = perf_counter()
    try:
        if path.stat().st_size > RESULT_BYTES + 65: raise ValueError("CACHE_LIMIT")
        data = path.read_bytes()
        checksum, packed = data[:64], data[65:]
        if data[64:65] != b"\n" or checksum.decode() != hashlib.sha256(packed).hexdigest(): raise ValueError("CACHE_INTEGRITY")
        with gzip.GzipFile(fileobj=io.BytesIO(packed)) as stream: raw = stream.read(EXPANDED_BYTES + 1)
        if len(raw) > EXPANDED_BYTES: raise ValueError("CACHE_EXPANSION_LIMIT")
        value = json.loads(raw)
        if value["key"] != key or value["envelope"]["report"]["analysis"]["model"] != model.metadata(): raise ValueError("CACHE_MODEL")
        timings["cache_load_ms"] = (perf_counter() - start) * 1000
        return value["envelope"], model, value["index"], {**timings, "cache_hit":True}
    except (OSError, ValueError, KeyError, TypeError, UnicodeError, EOFError): pass
    start = perf_counter(); full = unpack(archive)
    timings["decode_ms"] = (perf_counter() - start) * 1000
    start = perf_counter(); model = validate_snapshot(full["report"])
    timings["validation_ms"] = (perf_counter() - start) * 1000
    start = perf_counter(); records = full["report"]["analysis"]["records"]
    index = {"vectors":{r["record_id"]:model.embed(r["model_input"]) for r in records if r["complaints"]["aspects"]},
             "lexical":{r["record_id"]:[[m.group().strip(), sorted(lexical_terms(m.group().strip(), normalize_words=True))] for m in SENTENCE.finditer(r["model_input"])] for r in records}}
    timings["index_build_ms"] = (perf_counter() - start) * 1000
    write_start = perf_counter()
    raw = json.dumps({"key":key,"envelope":full,"index":index},ensure_ascii=False,separators=(",",":")).encode()
    if len(raw) <= EXPANDED_BYTES:
        packed = gzip.compress(raw, mtime=0)
        if len(packed) <= RESULT_BYTES:
            try:
                directory.mkdir(parents=True,exist_ok=True,mode=0o700)
                descriptor, temporary = tempfile.mkstemp(prefix=".index-", dir=directory)
                try:
                    with os.fdopen(descriptor,"wb") as stream:
                        stream.write(hashlib.sha256(packed).hexdigest().encode()+b"\n"+packed); stream.flush(); os.fsync(stream.fileno())
                    os.replace(temporary,path)
                    # Keep only two generated index files, never traverse other directories.
                    for old in sorted((p for p in directory.glob("*.index") if len(p.stem)==64 and all(c in "0123456789abcdef" for c in p.stem)),key=lambda p:p.stat().st_mtime,reverse=True)[2:]: old.unlink(missing_ok=True)
                finally: Path(temporary).unlink(missing_ok=True)
            except OSError: pass  # An unwritable derived cache must not disable local retrieval.
    timings["cache_write_ms"] = (perf_counter()-write_start)*1000
    return full, model, index, {**timings,"cache_hit":False}
