import { realOnlyMode } from "../../../../lib/demo/real-only.ts";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { POST as analyze } from "../analyze/route.ts";
import { localDemoAllowed, localReply } from "../../../../lib/demo/local.ts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  if (realOnlyMode()) return localReply({ error: "Bundled sample datasets are unavailable. Restore the saved real study or upload authorized real reviews." }, 404);
  try {
    // Fixed repository fixture only; no user-controlled file paths or cached metrics.
    const csv = await readFile(path.resolve(process.cwd(), "../fixtures/synthetic/synthetic_uc_250.csv"));
    const form = new FormData();
    form.append("dataset_type", "synthetic");
    form.append("authorized", "true");
    form.append("file", new File([csv], "synthetic_uc_250.csv", { type: "text/csv" }));
    const multipart = new Request(request.url, { method: "POST", body: form });
    const bytes = await multipart.arrayBuffer();
    const response = await analyze(new Request(request.url, { method: "POST", body: bytes, headers: {
      host: request.headers.get("host")!, origin: request.headers.get("origin")!,
      "x-voc-loopback": request.headers.get("x-voc-loopback")!,
      "content-type": multipart.headers.get("content-type")!, "content-length": String(bytes.byteLength),
    } }));
    if (!response.ok) return response;
    const report = await response.json(); const total = report.analysis.records.length;
    const dates = report.analysis.records.map((r: { source_created_at: string | null }) => r.source_created_at?.slice(0, 10)).filter(Boolean).sort();
    report.dataset = { type: "synthetic", independently_verified: false, sources: [{ source: "bundled synthetic_uc_250.csv" }], role_coverage: { customer: 0, service_professional: 0, unknown: total }, role_exclusions: 0, date_coverage: { start: dates[0] ?? null, end: dates.at(-1) ?? null, scope: "Bundled simulated recorded source dates", known_source_dates: dates.length, exact_instants: dates.length, excluded_from_exact_trends: total - dates.length }, limitations: ["Synthetic test data and simulated findings; not real customer evidence or a real-world accuracy estimate."] };
    return localReply(report);
  } catch { return localReply({ error: "Unable to load the bundled synthetic dataset. Check local files and Python configuration." }, 422); }
}
