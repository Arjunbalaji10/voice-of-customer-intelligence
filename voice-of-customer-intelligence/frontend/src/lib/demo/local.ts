// Identical opt-in, Host and Origin gate for every local demo mutation.
export function localDemoAllowed(request: Request) {
  const host = request.headers.get("host");
  if(process.env.VOC_HOSTED_APP==="true"){
    try{
      const origin=new URL(process.env.VOC_APP_ORIGIN||"").origin;
      return !!process.env.VOC_HOSTED_TOKEN&&request.headers.get("x-voc-hosted")===process.env.VOC_HOSTED_TOKEN&&host===new URL(origin).host&&request.headers.get("origin")===origin&&!["cross-site","same-site"].includes(request.headers.get("sec-fetch-site")||"");
    }catch{return false;}
  }
  return process.env.VOC_LOCAL_DEMO === "true" &&
    !!process.env.VOC_LOOPBACK_TOKEN &&
    request.headers.get("x-voc-loopback") === process.env.VOC_LOOPBACK_TOKEN &&
    (host === "localhost:3000" || host === "127.0.0.1:3000") &&
    request.headers.get("origin") === `http://${host}` &&
    (new URL(request.url).hostname === "localhost" || new URL(request.url).hostname === "127.0.0.1") &&
    !request.headers.has("forwarded");
}
export function localReply(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
export async function boundedJSON(request: Request, limit: number): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Invalid body");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new RangeError("Body too large"); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally { reader.releaseLock(); }
}
