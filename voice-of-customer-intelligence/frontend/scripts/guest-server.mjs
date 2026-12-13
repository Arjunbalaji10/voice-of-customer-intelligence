import capacity from "../capacity.json" with { type: "json" };
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import next from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("../..", import.meta.url));
process.env.VOC_PRELOADED_DIRECTORY ??= path.join(repository, "fixtures", "synthetic", "discovery");
process.env.VOC_ANALYSIS_STORE_DIRECTORY ??= path.join(repository, ".cache", "standalone-synthetic");
process.env.VOC_PYTHON_PATH ??= path.join(repository, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

// No configurable address or proxy: this listener is the trusted boundary.
process.env.VOC_LOOPBACK_TOKEN = randomBytes(32).toString("hex");
process.env.VOC_LOCAL_DEMO ??= "true";
const app = next({ dev: !process.argv.includes("--production"), hostname: "127.0.0.1", port: 3000 });
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer((req, res) => {
  delete req.headers["x-voc-loopback"];
  if (req.socket.localAddress !== "127.0.0.1" || req.socket.remoteAddress !== "127.0.0.1" ||
      req.headers.forwarded || req.headers["x-forwarded-host"] || req.headers["x-forwarded-for"]) {
    res.writeHead(403); res.end(); return;
  }
  req.headers["x-voc-loopback"] = process.env.VOC_LOOPBACK_TOKEN;
  void handle(req, res);
});
server.requestTimeout = capacity.client_ms + 5000;
server.headersTimeout = 10000;
server.maxConnections = 32;
server.listen(3000, "127.0.0.1");
