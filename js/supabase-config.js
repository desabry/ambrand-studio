/**
 * Supabase Configuration for Ambrand Studio
 * This file initializes the Supabase client and is shared across all pages.
 * Requires: <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 */

const SUPABASE_URL = 'https://ytmdxuxzxjcfenrzkxut.supabase.co';
// Publishable (client-side) key. Safe in the browser only while Row Level Security
// protects every table; never put the secret or service_role key here.
const SUPABASE_ANON_KEY = 'sb_publishable_FYv9XByx_XKmPaYGsnqHJA_mZOfpPAj';

// If the Supabase CDN script failed to load (offline, blocked by an ad blocker, etc.)
// keep the site working: supabaseClient is null and callers fall back gracefully.
var supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

if (!supabaseClient) {
    console.warn('Supabase library not available; running without database features.');
}
