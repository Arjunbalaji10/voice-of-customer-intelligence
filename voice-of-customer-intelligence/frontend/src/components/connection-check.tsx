"use client";

import { useState } from "react";

export function ConnectionCheck() {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("Connection has not been checked yet.");
  const [reachable, setReachable] = useState<boolean | null>(null);

  async function checkConnection() {
    setChecking(true);
    setReachable(null);
    setMessage("Checking Supabase connectivity…");
    try {
      const response = await fetch("/api/health/supabase", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      if (typeof result.message !== "string") throw new Error("Invalid response");
      setReachable(response.ok && result.status === "reachable");
      setMessage(result.message);
    } catch {
      setReachable(false);
      setMessage("The connection check could not finish. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-labelledby="connection-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500 uppercase">Environment check</p>
          <h2 id="connection-heading" className="mt-2 text-xl font-semibold">Supabase connectivity</h2>
        </div>
        <button
          type="button"
          onClick={checkConnection}
          disabled={checking}
          className="rounded-lg bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 disabled:cursor-wait disabled:opacity-60"
        >
          {checking ? "Checking…" : "Check connection"}
        </button>
      </div>
      <p role="status" aria-live="polite" aria-busy={checking} className={`mt-5 text-sm leading-6 ${reachable === true ? "text-emerald-700" : reachable === false ? "text-amber-800" : "text-slate-600"}`}>
        {message}
      </p>
      <p className="mt-3 text-xs leading-5 text-slate-500">Read-only service check. No customer data is accessed or changed. Configuration values are not displayed.</p>
    </section>
  );
}
