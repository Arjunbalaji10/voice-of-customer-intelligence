"""Fixed private archive bridge; reuse complete existing QA/search algorithms."""
import argparse
import json
from pathlib import Path
from engine.ingestion.storage import unpack
from engine.ingestion.limits import RESULT_BYTES
from engine.discovery.questions import answer_question
from engine.discovery.search import search_snapshot


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("directory", type=Path); args = parser.parse_args()
    directory = args.directory
    try:
        archive = directory / "details.gz"
        if archive.stat().st_size > RESULT_BYTES: raise ValueError("ARCHIVE_LIMIT")
        if (directory / "input.json").stat().st_size > 4096: raise ValueError("QUESTION_INPUT_LIMIT")
        body = json.loads((directory / "input.json").read_text(encoding="utf-8"))
        from time import perf_counter
        started = perf_counter(); data = archive.read_bytes(); read_ms = (perf_counter()-started)*1000
        cached = None
        if body.get("action") == "rag":
            from engine.discovery.retrieval_cache import load_index
            full, model, index, profile = load_index(data)
            cached = (model,index,profile)
        else:
            full = unpack(data)
        result = search_snapshot({"report": full["report"], "query": body["query"], "complaints_only": body["complaints_only"]}) if body.get("action") == "search" else {} if body.get("action") == "rag" else answer_question(full, body["question"])
        if body.get("action") == "rag":
            from engine.discovery.rag_retrieval import retrieve
            result = retrieve(full, body["question"], body.get("previous_question", ""), validated_model=cached[0], search_index=cached[1])
            result["profile"] = {"archive_read_ms":read_ms, **cached[2], **result.pop("profile")}
        raw = json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(raw) > (90000 if body.get("action") == "rag" else 30000): raise ValueError("ANSWER_LIMIT")
    except (KeyError, TypeError, ValueError, OSError):
        raw = b'{"error":"SESSION_QUERY_FAILED"}'
    (directory / "output.json").write_bytes(raw)


if __name__ == "__main__": main()
