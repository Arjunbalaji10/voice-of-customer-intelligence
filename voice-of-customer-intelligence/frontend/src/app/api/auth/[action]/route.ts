import { NextRequest } from "next/server";
import { handleAuthMutation, reply } from "@/lib/auth/policy";
import { requestSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== "login" && action !== "signup" && action !== "logout") return reply(404, "Not found.");
  try {
    const session = requestSession(request);
    return session.apply(await handleAuthMutation(action, request, session.config, session.auth));
  } catch { return reply(503, "Authentication is temporarily unavailable."); }
}
