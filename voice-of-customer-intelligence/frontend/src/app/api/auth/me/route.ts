import { NextRequest } from "next/server";
import { PRIVATE_HEADERS, reply, verifyUser } from "@/lib/auth/policy";
import { requestSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = requestSession(request);
    const result = await verifyUser(session.auth);
    return session.apply(result.user ? Response.json({ user: { id: result.user.id } }, { headers: PRIVATE_HEADERS }) :
      reply(result.status, "A verified account is required."));
  } catch { return reply(503, "Authentication is temporarily unavailable."); }
}
