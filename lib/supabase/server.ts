import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "./config";

// The client for Server Components and route handlers (file name as in Supabase's Next.js quickstart).
// Visitors never sign in, so there is no session: plain supabase-js with the publishable key, no
// @supabase/ssr. Add lib/supabase/client.ts only when a Client Component has to talk to Supabase.
export function createSupabaseServerClient(): SupabaseClient {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured (see .env.example)");
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
