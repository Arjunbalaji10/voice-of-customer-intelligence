import type { getAuthConfig } from "../env.ts";

export type AuthConfig = ReturnType<typeof getAuthConfig>;
export type ProviderError = { status?: number } | null;
export type VerifiedUser = { id: string; email_confirmed_at?: string | null };
export interface AuthGateway {
  verify(): Promise<{ user: VerifiedUser | null; error: ProviderError }>;
  login(email: string, password: string): Promise<{ error: ProviderError }>;
  signup(email: string, password: string, redirectTo: string): Promise<{ error: ProviderError }>;
  logout(): Promise<{ error: ProviderError }>;
  exchange(code: string): Promise<{ error: ProviderError }>;
}

export const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "no-referrer",
};

export function reply(status: number, message: string) {
  return Response.json({ message }, { status, headers: PRIVATE_HEADERS });
}

export async function verifyUser(auth: AuthGateway): Promise<
  { user: VerifiedUser; status: 200 } | { user: null; status: 401 | 403 | 503 }
> {
  try {
    const { user, error } = await auth.verify();
    if (error) return { user: null, status: !error.status || error.status >= 500 ? 503 : 401 };
    if (!user) return { user: null, status: 401 };
    if (!user.email_confirmed_at) return { user: null, status: 403 };
    return { user, status: 200 };
  } catch {
    return { user: null, status: 503 };
  }
}

export function allowedMutation(request: Request, config: AuthConfig) {
  return request.headers.get("origin") === config.appOrigin &&
    request.headers.get("sec-fetch-site") !== "cross-site";
}

async function credentials(request: Request, signup: boolean) {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") {
    return { error: 415 } as const;
  }
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > 4096)) return { error: 413 } as const;
  const reader = request.body?.getReader();
  if (!reader) return { error: 400 } as const;
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return { error: 413 } as const;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).sort().join(",") !== "email,password" ||
        typeof value.email !== "string" || typeof value.password !== "string") return { error: 400 } as const;
    const email = value.email.trim();
    const password = value.password;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < (signup ? 12 : 1) || password.length > 128) return { error: 400 } as const;
    return { email, password } as const;
  } catch { return { error: 400 } as const; }
}

export async function handleAuthMutation(
  action: "login" | "signup" | "logout", request: Request,
  config: AuthConfig, auth: AuthGateway,
) {
  if (!allowedMutation(request, config)) return reply(403, "Request origin is not allowed.");
  try {
    if (action === "logout") {
      const { error } = await auth.logout();
      return error ? reply(503, "Signed out locally. Remote session revocation could not be confirmed.") :
        reply(200, "Signed out.");
    }
    if (action === "signup" && !config.signupEnabled) return reply(403, "Account creation is not available yet.");
    const input = await credentials(request, action === "signup");
    if ("error" in input) return reply(input.error ?? 400, "Invalid sign-in request.");
    if (action === "signup") {
      const { error } = await auth.signup(input.email, input.password, `${config.appOrigin}/auth/callback`);
      if (error && (!error.status || error.status >= 500)) return reply(503, "Authentication is temporarily unavailable.");
      if (error?.status === 429) return reply(429, "Please wait before trying again.");
      // Same message for existing accounts and successful registration.
      return reply(200, "If registration is available for this email, check your inbox to confirm it.");
    }
    const { error } = await auth.login(input.email, input.password);
    if (error) {
      if (!error.status || error.status >= 500) return reply(503, "Authentication is temporarily unavailable.");
      if (error.status === 429) return reply(429, "Please wait before trying again.");
      return reply(401, "Unable to sign in. Check your credentials and email confirmation.");
    }
    const result = await verifyUser(auth);
    if (!result.user) {
      await auth.logout();
      return reply(result.status, "Unable to verify your account. Confirm your email before signing in.");
    }
    return reply(200, "Signed in.");
  } catch {
    return reply(503, "Authentication is temporarily unavailable.");
  }
}

export async function handleCallback(request: Request, config: AuthConfig, auth: AuthGateway) {
  const url = new URL(request.url);
  const codes = url.searchParams.getAll("code");
  const code = codes[0];
  // PKCE verifier in a host-only HttpOnly cookie binds this code to this browser.
  if (codes.length !== 1 || !code || code.length > 4096 || url.searchParams.has("error")) {
    return Response.redirect(`${config.appOrigin}/login?notice=confirmation-failed`, 303);
  }
  try {
    const { error } = await auth.exchange(code);
    if (error) return Response.redirect(`${config.appOrigin}/login?notice=confirmation-failed`, 303);
    const result = await verifyUser(auth);
    if (result?.user) return Response.redirect(`${config.appOrigin}/account`, 303);
    await auth.logout();
  } catch { /* Fixed failure redirect; never forward provider error details. */ }
  return Response.redirect(`${config.appOrigin}/login?notice=confirmation-failed`, 303);
}

export async function loadOwnedWorkspace(
  auth: AuthGateway, id: string,
  read: (id: string, ownerId: string) => Promise<{
    data: { id: string; name: string; owner_user_id: string } | null; error: boolean;
  }>,
) {
  const verified = await verifyUser(auth);
  if (!verified.user) return reply(verified.status, "A verified account is required.");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return reply(404, "Workspace not found.");
  }
  try {
    const { data, error } = await read(id, verified.user.id);
    if (error) return reply(503, "Workspace access is temporarily unavailable.");
    if (!data || data.owner_user_id !== verified.user.id) return reply(404, "Workspace not found.");
    return Response.json({ workspace: { id: data.id, name: data.name } }, { headers: PRIVATE_HEADERS });
  } catch { return reply(503, "Workspace access is temporarily unavailable."); }
}
