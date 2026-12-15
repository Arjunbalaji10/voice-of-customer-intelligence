"""Use the existing retrieval functions with a lossless prepared input."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from engine.discovery.research_assistant import inspect_existing, search

directory = Path(sys.argv[1])
body = json.loads((directory / 'input.json').read_bytes())
full = json.loads((directory / 'prepared-preloaded.json').read_bytes())
rows = full['rows']
if (directory / 'uploaded.json').exists():
    rows += json.loads((directory / 'uploaded.json').read_bytes())['rows']
if body.get('complaints_only'):
    rows = [row for row in rows if row.get('has_complaint', bool(row['themes']))]
if body.get('research_key') or 'evidence_ids' in body:
    result = inspect_existing(rows, body, full)
else:
    result = search(rows, body)
(directory / 'output.json').write_text(json.dumps(result, ensure_ascii=False), encoding='utf8')
