"""Offline timing and cached/uncached retrieval parity; never calls an LLM."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from time import perf_counter
from engine.discovery.rag_retrieval import retrieve
from engine.ingestion.storage import unpack


def signature(result):
    return hashlib.sha256(json.dumps(result["candidates"],sort_keys=True,ensure_ascii=False).encode()).hexdigest()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("archive",type=Path)
    args=parser.parse_args()
    question="What do customers report about refunds?"
    started=perf_counter(); full=unpack(args.archive.read_bytes()); decode_ms=(perf_counter()-started)*1000
    started=perf_counter(); reference=retrieve(full,question); baseline_ms=(perf_counter()-started)*1000
    results=[]
    with tempfile.TemporaryDirectory(prefix="rag-profile-") as folder:
        directory=Path(folder)
        (directory/"details.gz").write_bytes(args.archive.read_bytes())
        (directory/"input.json").write_text(json.dumps({"action":"rag","question":question}))
        for _ in range(2):
            started=perf_counter()
            subprocess.run([sys.executable,"-m","engine.discovery.session_data",folder],check=True,timeout=180,capture_output=True)
            elapsed=(perf_counter()-started)*1000
            value=json.loads((directory/"output.json").read_text(encoding="utf-8"))
            assert "error" not in value, "Retrieval worker failed"
            assert signature(value)==signature(reference), "Cached retrieval differs from uncached retrieval"
            results.append({"worker_ms":elapsed,"retrieval_ms":value["retrieval_ms"],**value["profile"]})
    print(json.dumps({"baseline_decode_ms":decode_ms,"baseline_retrieval_ms":baseline_ms,"reference_profile":reference["profile"],
                      "candidate_count":len(reference["candidates"]),"candidate_parity":True,"workers":results}))


if __name__=="__main__":main()
