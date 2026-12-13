"use client";

import { useState } from "react";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function logout() {
    setPending(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", cache: "no-store",
        signal: AbortSignal.timeout(12000) });
      if (response.ok || response.status === 503) {
        // A full navigation discards browser route caches. Server clears cookies
        // even when remote revocation fails after a valid logout request.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/login${response.ok ? "" : "?notice=logout-local"}`);
        return;
      }
      setMessage("Sign-out could not finish. Please try again.");
    } catch { setMessage("Sign-out could not finish. Please try again."); }
    setPending(false);
  }
  return <div><button type="button" disabled={pending} onClick={logout}
    className="rounded-lg bg-slate-950 px-5 py-3 text-white disabled:opacity-50">{pending ? "Signing out…" : "Sign out"}</button>
    <p role="status" className="mt-3 text-sm">{message}</p></div>;
}
