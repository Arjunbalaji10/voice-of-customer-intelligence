import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicConfig } from "../env";

export function getSupabaseConfig() {
  return getPublicConfig();
}

let client: SupabaseClient | undefined;

/** Lazy initialization keeps missing local configuration from breaking a build. */
export function getSupabaseClient(): SupabaseClient {
  if (!client) {
    const { url, publishableKey } = getSupabaseConfig();
    client = createClient(url, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
