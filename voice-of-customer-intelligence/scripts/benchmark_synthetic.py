"""Measure three isolated synthetic CLI runs; never use real customer inputs."""
import ctypes
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
from time import perf_counter


def main():
    Path("artifacts/benchmarks").mkdir(parents=True, exist_ok=True)
    runs = []
    for _ in range(3):
        start = perf_counter()
        result = subprocess.run([sys.executable, '-m', 'engine.discovery.pipeline',
            'fixtures/synthetic/synthetic_uc_250.csv', '--source', 'synthetic-uc-demo',
            '--as-of', '2026-12-08T00:00:00+00:00', '--output', 'artifacts/benchmarks/synthetic_dashboard.json',
            '--query', 'appointment delay'], capture_output=True, text=True, check=True)
        run = json.loads(result.stdout)
        run['subprocess_wall_seconds'] = perf_counter() - start
        runs.append(run)
    report = {'synthetic_only': True, 'measured_at': datetime.now(timezone.utc).isoformat(),
        'scope': 'Three fresh CLI processes, frontend build stopped; subprocess timing includes interpreter startup and JSON writing. Traced allocations exclude interpreter; Windows process peak includes it.', 'runs': runs}
    if sys.platform == 'win32':
        class Memory(ctypes.Structure):
            _fields_ = [('length', ctypes.c_ulong), ('load', ctypes.c_ulong)] + [(name, ctypes.c_ulonglong) for name in ('total_physical', 'available_physical', 'total_page', 'available_page', 'total_virtual', 'available_virtual', 'extended')]
        memory = Memory(); memory.length = ctypes.sizeof(memory)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(memory)):
            report['host_total_ram_gib'] = memory.total_physical / 1024**3
            report['host_available_ram_gib_at_end'] = memory.available_physical / 1024**3
    Path('artifacts/benchmarks/synthetic_benchmark.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))

if __name__ == '__main__': main()
