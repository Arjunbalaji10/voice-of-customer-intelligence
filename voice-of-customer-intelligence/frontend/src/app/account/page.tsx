import { redirect } from "next/navigation";
import { readSession } from "@/lib/supabase/server";
import { verifyUser } from "@/lib/auth/policy";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

export default async function Account() {
  // The page verifies independently of Proxy. Never trust a client cookie alone.
  const session = await readSession();
  const result = await verifyUser(session.auth);
  if (result.status === 503) return <main className="mx-auto max-w-xl p-8"><h1>Account temporarily unavailable</h1><p>Please try again shortly.</p></main>;
  if (!result.user) redirect("/login");
  return <main className="mx-auto max-w-xl space-y-6 px-6 py-16">
    <h1 className="text-3xl font-semibold">Your account</h1>
    <p>You are signed in with a verified email. Workspace access is checked separately for each request.</p>
    <p className="text-sm text-slate-600">Uploads and processing are coming in a later phase.</p>
    <LogoutButton />
  </main>;
}
