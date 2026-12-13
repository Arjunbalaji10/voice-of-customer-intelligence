import { NextRequest } from "next/server";
import { handleCallback, reply } from "@/lib/auth/policy";
import { requestSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = requestSession(request);
    return session.apply(await handleCallback(request, session.config, session.auth));
  } catch { return reply(503, "Confirmation is temporarily unavailable. Try signing in again."); }
}
