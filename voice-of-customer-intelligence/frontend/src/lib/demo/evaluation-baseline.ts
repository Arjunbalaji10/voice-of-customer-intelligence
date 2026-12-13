import { createHash } from "node:crypto";
import { open, realpath } from "node:fs/promises";
import path from "node:path";
import { localDemoAllowed, localReply } from "./local.ts";
import { MAX_FILE_BYTES } from "./upload.ts";

const runId = "20261208T185836Z-bd0438959835";
const artifacts = {
  json: {
    filename: `${runId}.json`, type: "application/json",
    hash: "8ac33e9ba678bf9f21b32ecd0b4f24ae2d33646238b860f758b4851e3b57307e",
  },
  markdown: {
    filename: `${runId}.md`, type: "text/markdown; charset=utf-8",
    hash: "87eb8b613b4ee8581dd7885441367221027e409c5d7573813e2cfb8877f8154a",
  },
};

export async function readPreservedArtifact(request: Request, root = path.resolve(process.cwd(), "..")) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  const params = [...new URL(request.url).searchParams];
  const format = params[0]?.[1];
  if (params.length !== 1 || params[0][0] !== "format" || (format !== "json" && format !== "markdown")) {
    return localReply({ error: "Choose a supported baseline format." }, 400);
  }
  // Next may expose a stream even for an empty POST. Reject bytes, not the stream itself.
  if (request.body) {
    const reader = request.body.getReader();
    try {
      const { done } = await reader.read();
      if (!done) {
        await reader.cancel();
        return localReply({ error: "Baseline requests must have an empty body." }, 400);
      }
    } catch {
      return localReply({ error: "Unable to read baseline request." }, 400);
    } finally { reader.releaseLock(); }
  }
  const artifact = artifacts[format];
  try {
    const directory = path.join(await realpath(root), "artifacts", "evaluation");
    const filename = path.join(directory, artifact.filename);
    if (await realpath(filename) !== filename) return localReply({ error: "Unexpected artifact location." }, 422);
    const file = await open(filename, "r");
    let bytes: Buffer;
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size < 1 || stat.size > MAX_FILE_BYTES) return localReply({ error: "Invalid artifact size." }, 422);
      bytes = await file.readFile();
    } finally { await file.close(); }
    if (createHash("sha256").update(bytes).digest("hex") !== artifact.hash) {
      return localReply({ error: "Preserved artifact checksum mismatch." }, 422);
    }
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": artifact.type,
      "Content-Disposition": `attachment; filename="${artifact.filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return localReply({ error: "Preserved artifact is missing." }, 404);
    return localReply({ error: "Unable to read the preserved artifact." }, 422);
  }
}
