import { readPreservedArtifact } from "../../../../lib/demo/evaluation-baseline.ts";

export const runtime = "nodejs";

export function POST(request: Request) {
  return readPreservedArtifact(request);
}
