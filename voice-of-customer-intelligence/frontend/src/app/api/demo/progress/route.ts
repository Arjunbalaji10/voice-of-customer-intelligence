import { localDemoAllowed, localReply } from "../../../../lib/demo/local.ts";
import { guestSessions, sessionId } from "../../../../lib/demo/sessions.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try { return localReply({ progress: guestSessions.progress(sessionId(request)) }); }
  catch { return localReply({ error: "Guest session missing or expired" }, 401); }
}
export async function DELETE(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try { return localReply({ status: guestSessions.cancel(sessionId(request)) ? "cancelling" : "idle" }); }
  catch { return localReply({ error: "Guest session missing or expired" }, 401); }
}
