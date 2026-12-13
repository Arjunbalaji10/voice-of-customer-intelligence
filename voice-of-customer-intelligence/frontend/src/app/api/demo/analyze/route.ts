import { localDemoAllowed } from "../../../../lib/demo/local.ts";
import { authorizeDatasetBytes } from "../../../../lib/demo/dataset-authorization.ts";
import { guestSessions, GuestError, sessionId } from "../../../../lib/demo/sessions.ts";
import { isReport } from "../../../../lib/demo/report.ts";

import { boundedUpload, executeGuest } from "../../../../lib/demo/resources.ts";
import { mkdtemp, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REPORT_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_BYTES + 65536;

let processing = false;

export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return Response.json({ error: "Local demo access only." }, { status: 403 });
  // Retain the stateless synthetic upload client until Task 3 adopts sessions.
  if (!request.headers.get("cookie")?.includes("voc_guest=")) return analyze(request);
  try {
    const id = sessionId(request);
    const result = await guestSessions.run(id, async signal => {
      const response = await analyze(request, signal);
      if (!response.ok) throw response;
      const result: unknown = await response.json();
      if (!isReport(result)) throw new GuestError("Generated report failed validation", 422);
      return { normalized: Buffer.alloc(0), result };
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Response) return error;
    return Response.json({ error: error instanceof GuestError ? error.message : "Analysis failed" }, { status: error instanceof GuestError ? error.status : 422 });
  }
}

async function analyze(request: Request, signal?: AbortSignal) {
  if (!localDemoAllowed(request)) {
    return Response.json(
      { error: "Local demo access only." },
      { status: 403 }
    );
  }

  const length = Number(
    request.headers.get("content-length")
  );

  if (
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > MAX_REQUEST_BYTES
  ) {
    return Response.json(
      { error: "Invalid request size." },
      { status: 413 }
    );
  }

  if (processing) {
    return Response.json(
      { error: "Another analysis is running." },
      { status: 429 }
    );
  }

  processing = true;
  let tempDir: string | undefined;

  try {
    const formData = await boundedUpload(request, MAX_REQUEST_BYTES, signal);
    // This compatibility endpoint only supports explicitly authorized synthetic
    // canonical CSVs. Real and historical imports use the session upload adapter.
    if (formData.get("authorized") !== "true" || formData.get("dataset_type") !== "synthetic") {
      return Response.json({ error: "Explicit synthetic dataset selection and authorization are required. Use CSV Upload for real customer reviews." }, { status: 400 });
    }
    if (formData.getAll("file").length > 10) throw new RangeError("File count limit");
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return Response.json(
        { error: "Please select a CSV file." },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      return Response.json(
        { error: "Only CSV files are supported." },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return Response.json(
        { error: "CSV must be between 1 byte and 5 MiB." },
        { status: 400 }
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    try {
      authorizeDatasetBytes(data, "synthetic");
    } catch (error) {
      if (!(error instanceof GuestError)) throw error;
      return Response.json({ error: error.message, code: error.code }, { status: error.status });
    }

    tempDir = await mkdtemp(
      path.join(tmpdir(), "voc-demo-")
    );

    const inputPath = path.join(tempDir, "feedback.csv");
    const outputPath = path.join(tempDir, "report.json");

    await writeFile(
      inputPath,
      data
    );

    const projectRoot = path.resolve(process.cwd(), "..");

    const python =
      process.env.VOC_PYTHON_PATH || "python";

    await executeGuest(
      python,
      [
        "-m",
        "engine.ingestion",
        inputPath,
        "--source",
        "synthetic-demo",
        "--output",
        outputPath,
        "--as-of",
        "2026-12-08T00:00:00+00:00",
      ],
      projectRoot, outputPath, guestSessions.limits.timeout, signal
    );

    const reportStat = await stat(outputPath);

    if (reportStat.size > MAX_REPORT_BYTES) {
      return Response.json(
        { error: "Generated report exceeds the demo limit." },
        { status: 413 }
      );
    }

    const report = JSON.parse(
      await readFile(outputPath, "utf8")
    );
    const total = report.analysis.records.length;
    const dates = report.analysis.records.map((r: { source_created_at: string | null }) => r.source_created_at?.slice(0, 10)).filter(Boolean).sort();
    report.dataset = { type: "synthetic", independently_verified: false, sources: [{ source: "synthetic-demo" }], role_coverage: { customer: 0, service_professional: 0, unknown: total }, role_exclusions: 0, date_coverage: { start: dates[0] ?? null, end: dates.at(-1) ?? null, scope: "Declared synthetic recorded source dates", known_source_dates: dates.length, exact_instants: dates.length, excluded_from_exact_trends: total - dates.length }, limitations: ["Synthetic test data and simulated findings; not real customer evidence or a real-world accuracy estimate."] };

    return Response.json(report, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      {
        error: "Analysis failed. Check the CSV format and Python configuration.",
      },
      { status: 422 }
    );
  } finally {
    try {
      if (tempDir) {
        await rm(tempDir, {
          recursive: true,
          force: true,
        });
      }
    } finally {
      processing = false;
    }
  }
}
