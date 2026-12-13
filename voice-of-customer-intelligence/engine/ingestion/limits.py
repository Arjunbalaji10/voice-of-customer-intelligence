"""Shared bounded capacity policy for the local workflow."""
import json
from pathlib import Path
CAPACITY = json.loads((Path(__file__).resolve().parents[2] / "frontend/capacity.json").read_text())
MAX_ROWS = CAPACITY["max_rows"]
MAX_BYTES = CAPACITY["input_bytes"]
LOCAL_FILE_BYTES = CAPACITY["local_file_bytes"]
LOCAL_BATCH_BYTES = CAPACITY["local_batch_bytes"]
RESULT_BYTES = CAPACITY["result_bytes"]
EXPANDED_BYTES = CAPACITY["expanded_bytes"]
