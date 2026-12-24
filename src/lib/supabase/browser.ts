import { createBrowserClient } from "@supabase/ssr";

export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  // The set-password form reads emailed links itself. This client expects a different
  // link format and would reject them.
  return createBrowserClient(url, anonKey, { auth: { detectSessionInUrl: false } });
}
