import { localDemoAllowed, localReply } from "../../../../lib/demo/local.ts";
import { guestSessions, GuestError, sessionCookie, sessionId } from "../../../../lib/demo/sessions.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    // Invalid supplied cookies fail closed instead of silently changing ownership.
    if (request.headers.get("cookie")?.includes("voc_guest=")) return localReply(guestSessions.read(sessionId(request)));
    const id = guestSessions.create();
    const response = localReply(guestSessions.read(id)); response.headers.set("Set-Cookie", sessionCookie(id)); return response;
  } catch (error) {
    const status = error instanceof GuestError ? error.status : 500;
    const response = localReply({ error: error instanceof GuestError ? error.message : "Session failed" }, status);
    if (status === 401) clearGuestCookies(response);
    return response;
  }
}
function clearGuestCookies(response: Response) {
  response.headers.append("Set-Cookie", sessionCookie("", 0));
  response.headers.append("Set-Cookie", "voc_guest=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"+(process.env.VOC_HOSTED_APP==="true"?"; Secure":""));
}
export async function GET(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try { return localReply(guestSessions.read(sessionId(request))); }
  catch { return localReply({ error: "Guest session missing or expired" }, 401); }
}
export async function DELETE(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    guestSessions.reset(sessionId(request));
    const response = localReply({ status: "reset" }); clearGuestCookies(response); return response;
  } catch { const response = localReply({ error: "Guest session missing or expired" }, 401); clearGuestCookies(response); return response; }
}
