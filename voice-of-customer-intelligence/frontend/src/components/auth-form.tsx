"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function AuthForm({ mode, available = true }: { mode: "login" | "signup"; available?: boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(available ? "" : "Account creation is not available yet.");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !available) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ email: data.get("email"), password: data.get("password") }),
        cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      setMessage(typeof result.message === "string" ? result.message : "The request could not finish.");
      if (response.ok) {
        form.reset();
        // Full navigation intentionally discards cached routes from a prior user.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (mode === "login") window.location.assign("/account");
      }
    } catch { setMessage("The request could not finish. Please try again."); }
    finally { setPending(false); }
  }
  return <form onSubmit={submit} className="mt-6 space-y-5">
    <div><label htmlFor="email" className="block text-sm font-medium">Email</label>
      <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
        disabled={!available || pending} className="mt-2 w-full rounded-lg border border-slate-300 p-3" /></div>
    <div><label htmlFor="password" className="block text-sm font-medium">Password</label>
      <input id="password" name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
        required minLength={mode === "signup" ? 12 : 1} maxLength={128} disabled={!available || pending}
        className="mt-2 w-full rounded-lg border border-slate-300 p-3" />
      {mode === "signup" && <p className="mt-2 text-xs text-slate-600">Use at least 12 characters. Confirm your email before signing in.</p>}</div>
    <button disabled={!available || pending} className="w-full rounded-lg bg-slate-950 px-5 py-3 text-white disabled:opacity-50">
      {pending ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
    <p role="status" aria-live="polite" className="text-sm text-slate-700">{message}</p>
    <Link href={mode === "login" ? "/signup" : "/login"} prefetch={false} className="block text-sm underline">
      {mode === "login" ? "Create an account" : "Already have an account? Sign in"}</Link>
  </form>;
}
