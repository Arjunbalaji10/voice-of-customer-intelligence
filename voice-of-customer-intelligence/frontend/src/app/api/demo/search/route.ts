import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";
import { isReport } from "../../../../lib/demo/report.ts";
import { validHits } from "../../../../lib/demo/search.ts";

export const runtime = "nodejs";
const execute = promisify(execFile);
let processing = false;
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  if (processing) return localReply({ error: "Another search is running." }, 429);
  processing = true;
  let directory: string | undefined;
  try {
    let body: unknown;
    try { body = await boundedJSON(request, 5 * 1024 * 1024); }
    catch (err) { return localReply({ error: "Invalid search request." }, err instanceof RangeError ? 413 : 400); }
    if (!body || typeof body !== "object" || !("report" in body) || !("query" in body) || !("complaints_only" in body) ||
        !isReport(body.report) || typeof body.query !== "string" || !body.query.trim() || body.query.length > 500 || typeof body.complaints_only !== "boolean") {
      return localReply({ error: "Supply a valid report, query and complaint filter." }, 400);
    }
    directory = await mkdtemp(path.join(tmpdir(), "voc-search-"));
    const input = path.join(directory, "input.json");
    const output = path.join(directory, "output.json");
    await writeFile(input, JSON.stringify({ report: body.report, query: body.query.trim(), complaints_only: body.complaints_only }));
    await execute(process.env.VOC_PYTHON_PATH || "python", ["-m", "engine.discovery.search", "--input", input, "--output", output], {
      cwd: path.resolve(process.cwd(), ".."), timeout: 60000, maxBuffer: 1024 * 1024, windowsHide: true,
    });
    if ((await stat(output)).size > 256 * 1024) throw new Error("Output limit");
    const result: unknown = JSON.parse(await readFile(output, "utf8"));
    if (!result || typeof result !== "object" || !("hits" in result) || !validHits(result.hits, body.report, body.complaints_only)) throw new Error("Invalid search evidence");
    return localReply(result);
  } catch {
    return localReply({ error: "Search requires a current compatible pipeline report and working local Python configuration. Reanalyze the synthetic CSV if needed." }, 422);
  } finally {
    try { if (directory) await rm(directory, { recursive: true, force: true }); }
    finally { processing = false; }
  }
}
