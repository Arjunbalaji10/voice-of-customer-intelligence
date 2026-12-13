import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { AuthConfig, AuthGateway } from "../auth/policy.ts";

export type CookieValue = { name: string; value: string; options: CookieOptions };
export const SESSION_COOKIE = "voc-auth";

export function sessionCookieOptions(config: AuthConfig): CookieOptions {
  return { path: "/", httpOnly: true, sameSite: "lax", secure: config.secureCookies, maxAge: 60 * 60 * 24 * 7 };
}

export function createSession(
  config: AuthConfig,
  getCookies: () => { name: string; value: string }[],
  setCookies: (values: CookieValue[], headers: Record<string, string>) => void,
  fetcher: typeof fetch = fetch,
) {
  const cookieOptions = sessionCookieOptions(config);
  const client = createServerClient(config.url, config.publishableKey, {
    cookieOptions: { ...cookieOptions, name: SESSION_COOKIE },
    cookies: {
      getAll: getCookies,
      setAll: (values, headers) => setCookies(values.map(({ name, value, options }) => ({
        name, value, options: { ...options, httpOnly: true, sameSite: "lax", secure: config.secureCookies, path: "/" },
      })), headers),
    },
    global: {
      fetch: (input, init) => fetcher(input, { ...init, cache: "no-store", redirect: "error",
        signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(8000)]) }),
    },
  });
  function clearCookies() {
    setCookies(getCookies().filter(({ name }) => name === SESSION_COOKIE ||
      name.startsWith(`${SESSION_COOKIE}.`) || name.startsWith(`${SESSION_COOKIE}-`))
      .map(({ name }) => ({ name, value: "", options: { ...cookieOptions, maxAge: 0 } })),
    { "Cache-Control": "private, no-store, max-age=0" });
  }
  const auth: AuthGateway = {
    verify: async () => {
      const { data, error } = await client.auth.getUser();
      return { user: data.user, error };
    },
    login: async (email, password) => {
      const { error } = await client.auth.signInWithPassword({ email, password });
      return { error };
    },
    signup: async (email, password, redirectTo) => {
      const { error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
      // If server configuration ever auto-confirms, do not silently log in a signup.
      // Keep PKCE verifier until the confirmation callback; clear only session cookies.
      if (!error) {
        setCookies(getCookies().filter(({ name }) => name === SESSION_COOKIE || name.startsWith(`${SESSION_COOKIE}.`))
          .map(({ name }) => ({ name, value: "", options: { ...cookieOptions, maxAge: 0 } })),
        { "Cache-Control": "private, no-store, max-age=0" });
      }
      return { error };
    },
    logout: async () => {
      try { return { error: (await client.auth.signOut({ scope: "local" })).error }; }
      finally { clearCookies(); }
    },
    exchange: async (code) => ({ error: (await client.auth.exchangeCodeForSession(code)).error }),
  };
  return { client, auth };
}
