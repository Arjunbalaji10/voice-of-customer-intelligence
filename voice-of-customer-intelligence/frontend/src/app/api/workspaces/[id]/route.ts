import { NextRequest } from "next/server";
import { loadOwnedWorkspace, reply } from "@/lib/auth/policy";
import { requestSession } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = requestSession(request);
    return session.apply(await loadOwnedWorkspace(session.auth, id, async (workspaceId, ownerId) => {
      // User JWT enforces RLS; explicit owner predicate is defense in depth.
      const { data, error } = await session.client.from("workspaces")
        .select("id,name,owner_user_id").eq("id", workspaceId).eq("owner_user_id", ownerId).maybeSingle();
      return { data, error: Boolean(error) };
    }));
  } catch { return reply(503, "Workspace access is temporarily unavailable."); }
}
