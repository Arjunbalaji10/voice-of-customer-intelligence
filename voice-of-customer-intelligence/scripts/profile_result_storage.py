"""Measure major fields in the real synthetic output, without changing limits."""
import json
from pathlib import Path
import tempfile
from unittest.mock import patch

from engine.ingestion import browser
from engine.ingestion.csv_import import InvalidCSV
from engine.ingestion.storage import profile


def main():
    dumps = json.dumps; result = {}
    def capture(value, *args, **kwargs):
        if isinstance(value, dict) and "report" in value and "import" in value:
            result.update(profile(value))
        return dumps(value, *args, **kwargs)
    # profile uses json.dumps too: capture only the outer original serialization.
    busy = False
    def safe_capture(value, *args, **kwargs):
        nonlocal busy
        if busy: return dumps(value, *args, **kwargs)
        busy = True
        try: return capture(value, *args, **kwargs)
        finally: busy = False
    with tempfile.TemporaryDirectory() as name:
        directory = Path(name)
        (directory / "input-0.csv").write_bytes(Path("fixtures/synthetic/synthetic_uc_5000.csv").read_bytes())
        (directory / "config.json").write_text(dumps([{"source": "synthetic_uc_5000", "authorized": True}]))
        try:
            with patch.object(browser.json, "dumps", safe_capture): browser.process(directory)
        except InvalidCSV as error:
            if str(error) != "RESULT_TOO_LARGE": raise
    target = Path("artifacts/benchmarks/task7a1-profile.json"); target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(dumps(result, indent=2), encoding="utf-8"); print(dumps(result, indent=2))


if __name__ == "__main__": main()
