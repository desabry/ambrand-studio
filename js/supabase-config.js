/**
 * Supabase Configuration for Ambrand Studio
 * This file initializes the Supabase client and is shared across all pages.
 * Requires: <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 */

const SUPABASE_URL = 'https://ytmdxuxzxjcfenrzkxut.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl0bWR4dXh6eGpjZmVucnpreHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxMDA3NTQsImV4cCI6MjA5MzY3Njc1NH0.m494bYf60wx6rfZqU7O68yseYY4FDeZYzlVGvvNwmNk';

// If the Supabase CDN script failed to load (offline, blocked by an ad blocker, etc.)
// keep the site working: supabaseClient is null and callers fall back gracefully.
var supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

if (!supabaseClient) {
    console.warn('Supabase library not available; running without database features.');
}
