import { AuthForm } from "@/components/auth-form";
import Link from "next/link";
import { getAuthConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  "confirmation-failed": "Confirmation could not finish. Try the confirmation link in the browser where you signed up, or sign in again.",
  "verification-required": "Confirm your email before signing in.",
  "logout-local": "Local sign-out was requested. Remote session revocation could not be confirmed. Sign in again if needed.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  let configured = true;
  try { getAuthConfig(); } catch { configured = false; }
  const params = await searchParams;
  return <main className="mx-auto max-w-md px-6 py-16">
    <Link href="/" className="text-sm underline">Customer Intelligence</Link>
    <h1 className="mt-8 text-3xl font-semibold">Sign in</h1>
    {params.notice && notices[params.notice] && <p role="status" className="mt-4 text-sm">{notices[params.notice]}</p>}
    {configured ? <AuthForm mode="login" /> : <p role="status" className="mt-6">Sign-in is temporarily unavailable.</p>}
  </main>;
}
