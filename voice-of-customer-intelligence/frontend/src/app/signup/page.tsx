import { AuthForm } from "@/components/auth-form";
import { getAuthConfig } from "@/lib/env";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function Signup() {
  let available = false;
  try { available = getAuthConfig().signupEnabled; } catch { /* Fail closed. */ }
  return <main className="mx-auto max-w-md px-6 py-16">
    <Link href="/" className="text-sm underline">Customer Intelligence</Link>
    <h1 className="mt-8 text-3xl font-semibold">Create account</h1>
    <AuthForm mode="signup" available={available} />
  </main>;
}
