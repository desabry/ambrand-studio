import { attach, offlineFetch } from "@/lib/offline/engine";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

// Public values: the URL and the publishable key are meant for the browser.
// All data access is enforced by Row Level Security in the database.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ytmdxuxzxjcfenrzkxut.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_FYv9XByx_XKmPaYGsnqHJA_mZOfpPAj";

let client: SupabaseClient | null = null;

export function createClient(): SupabaseClient {
  if (!client) {
    client = createSupabaseClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "ambrand-admin-auth" },
      global: { fetch: offlineFetch },
    });
    attach(client, SUPABASE_URL);
  }
  return client;
}
