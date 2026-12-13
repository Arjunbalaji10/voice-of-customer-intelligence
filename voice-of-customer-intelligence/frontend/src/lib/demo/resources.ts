import { execFile } from "node:child_process";
import { once } from "node:events";
import { stat } from "node:fs/promises";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { GuestError, INPUT_BYTES } from "./sessions.ts";

export async function withGuestDirectory<T>(work: (directory: string) => Promise<T>) {
  const directory = await mkdtemp(path.join(tmpdir(), "voc-guest-"));
  try { return await work(directory); }
  finally { await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); }
}

export async function boundedUpload(request: Request, limit: number, signal?: AbortSignal) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const chunks: Uint8Array[] = []; let size = 0;
  const cancel = () => { void reader.cancel(); };
  const timer = setTimeout(cancel, 10000);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    for (;;) {
      if (signal?.aborted) throw new Error("Cancelled");
      const value = await reader.read(); if (value.done) break;
      size += value.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new RangeError("Upload limit exceeded"); }
      chunks.push(value.value);
    }
    return new Request(request.url, { method: "POST", headers: request.headers, body: Buffer.concat(chunks) }).formData();
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); reader.releaseLock(); }
}

export async function executeGuest(python: string, args: string[], cwd: string, output: string, timeout: number, signal?: AbortSignal, onProgress?: (value: unknown) => void) {
  const shared = globalThis as typeof globalThis & { vocGuestChildBusy?: boolean };
  if (shared.vocGuestChildBusy) throw new GuestError("Another local processing operation is running.", 429);
  shared.vocGuestChildBusy = true;
  try { await execute(python, args, cwd, output, timeout, signal, onProgress); }
  finally { shared.vocGuestChildBusy = false; }
}

async function execute(python: string, args: string[], cwd: string, output: string, timeout: number, signal?: AbortSignal, onProgress?: (value: unknown) => void) {
  // Wait for process close, not merely the early AbortError callback, before
  // the caller removes its private temporary directory.
  const child = execFile(python, args, { cwd, windowsHide: true, timeout, killSignal: "SIGKILL", maxBuffer: 1024 * 1024 });
  const closed = once(child, "close");
  let pending = "";
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => {
    pending += chunk;
    const lines = pending.split("\n"); pending = lines.pop() ?? "";
    if (pending.length > 4096) pending = "";
    for (const line of lines) { if (line.length > 4096) continue; try { onProgress?.(JSON.parse(line)); } catch { /* Never log untrusted process text. */ } }
  });
  let failure = false;
  const kill = () => { failure = true; child.kill("SIGKILL"); };
  signal?.addEventListener("abort", kill, { once: true });
  if (signal?.aborted) kill();
  const monitor = setInterval(() => {
    void stat(output).then(s => { if (s.size > INPUT_BYTES) kill(); }).catch(() => {});
  }, 50);
  try {
    const [code] = await closed;
    if (failure || code !== 0) throw new Error("Guest process failed");
  } finally { clearInterval(monitor); signal?.removeEventListener("abort", kill); }
}
