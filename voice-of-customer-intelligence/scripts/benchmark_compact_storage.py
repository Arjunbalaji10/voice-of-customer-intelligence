"""Fresh processes with the same measurement boundaries as Task 7A."""
from datetime import datetime, timezone
import json
from pathlib import Path
import platform
import subprocess
import sys
from time import perf_counter


def main():
    runs = []
    for size in (250, 1000, 2500, 5000):
        began = perf_counter()
        result = subprocess.run([sys.executable, "-m", "scripts.benchmark_large_synthetic", "--worker", str(size), "--compact"], capture_output=True, text=True, check=True, timeout=60)
        run = json.loads(result.stdout); run["subprocess_seconds_including_qa"] = perf_counter() - began
        runs.append(run); print(json.dumps({k: v for k, v in run.items() if k != "events"}), flush=True)
    destination = Path("artifacts/benchmarks/task7a1-python.json"); destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps({"measured_at": datetime.now(timezone.utc).isoformat(), "python": sys.version, "platform": platform.platform(), "comparison": "Same fresh-process worker, fixtures, tracemalloc/model-method timers and total adapter boundary as Task 7A; compact=True. One sample per size; background host activity uncontrolled. Memory sampled before archive serialization as before, not whole-workflow peak.", "runs": runs}, indent=2), encoding="utf-8")


if __name__ == "__main__": main()
