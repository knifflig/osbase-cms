import { env } from "@/env";
import type { SupabaseConfig } from "./health";

/** The Supabase project this site reads from, or null when it is not configured (a build from the CMS snapshot). */
export function supabaseConfig(): SupabaseConfig | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}
