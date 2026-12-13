import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function result(status: string, message: string, code: number) {
  return NextResponse.json(
    { status, message },
    { status: code, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  let config: ReturnType<typeof getSupabaseConfig>;
  try {
    config = getSupabaseConfig();
  } catch {
    return result(
      "configuration_required",
      "Check the Supabase URL and publishable key in frontend/.env.local, then restart the server.",
      503,
    );
  }

  try {
    // Read public service settings only. No user sessions, tables, or writes.
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.publishableKey },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return result(
        "unavailable",
        "Supabase did not accept the connectivity check. Check project availability and configuration.",
        503,
      );
    }

    // Confirm a service response, rather than accepting an unrelated HTML page.
    const settings: unknown = await response.json();
    if (
      !settings || typeof settings !== "object" ||
      !("external" in settings) || typeof settings.external !== "object" ||
      settings.external === null
    ) {
      return result("unavailable", "Supabase returned an unexpected service response.", 503);
    }

    return result(
      "reachable",
      "Supabase is reachable. This verifies service connectivity only, not database access.",
      200,
    );
  } catch {
    // Never serialize upstream payloads, request headers, URLs, or exception details.
    return result(
      "unavailable",
      "Unable to reach Supabase. Check your connection and project availability, then try again.",
      503,
    );
  }
}
