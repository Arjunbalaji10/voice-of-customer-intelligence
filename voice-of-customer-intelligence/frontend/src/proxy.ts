import { NextRequest, NextResponse } from "next/server";
import { verifyUser, reply } from "./lib/auth/policy";
import { requestSession } from "./lib/supabase/server";

export async function proxy(request: NextRequest) {
  try {
    const session = requestSession(request);
    const result = await verifyUser(session.auth);
    if (!result.user) {
      if (result.status === 503) return session.apply(reply(503, "Authentication is temporarily unavailable."));
      const target = new URL("/login", session.config.appOrigin);
      if (result.status === 403) target.searchParams.set("notice", "verification-required");
      return session.apply(NextResponse.redirect(target));
    }
    // Pass refreshed request cookies onward and preserve Set-Cookie on response.
    return session.apply(NextResponse.next({ request }));
  } catch { return reply(503, "Authentication is temporarily unavailable."); }
}

export const config = { matcher: ["/account/:path*"] };
