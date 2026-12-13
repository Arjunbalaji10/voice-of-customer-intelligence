export class ConfigurationError extends Error {
  constructor() {
    super("Required configuration is missing or invalid.");
    this.name = "ConfigurationError";
  }
}

export type Environment = Record<string, string | undefined>;

function origin(value: string | undefined): string {
  try {
    if (!value) throw new ConfigurationError();
    const parsed = new URL(value.trim());
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if ((!loopback && parsed.protocol !== "https:") ||
        !["https:", "http:"].includes(parsed.protocol) ||
        parsed.username || parsed.password || parsed.search || parsed.hash ||
        parsed.pathname !== "/") throw new ConfigurationError();
    return parsed.origin;
  } catch {
    throw new ConfigurationError();
  }
}

export function getPublicConfig(env: Environment = {
  // Explicit property access lets Next.js inline public settings in browser
  // consumers of the legacy helper. No private environment is passed to it.
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
}) {
  const url = origin(env.NEXT_PUBLIC_SUPABASE_URL);
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!publishableKey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new ConfigurationError();
  }
  return { url, publishableKey };
}

export function getAuthConfig(env: Environment = process.env) {
  const signupFlag = env.VOC_AUTH_SIGNUP_ENABLED ?? "false";
  if (!["true", "false"].includes(signupFlag)) throw new ConfigurationError();
  const appOrigin = origin(env.VOC_APP_ORIGIN ??
    (env.NODE_ENV !== "production" ? "http://localhost:3000" : undefined));
  return {
    ...getPublicConfig(env), appOrigin, signupEnabled: signupFlag === "true",
    secureCookies: appOrigin.startsWith("https:"),
  };
}
