// The cms-media edge function (handler.ts explains it). Supabase's edge runtime provides SUPABASE_URL and
// SUPABASE_ANON_KEY; the function never uses a service key. JWT verification must be off for it: an <img>
// sends no token.
import { handle } from "./handler.ts";

const env = {
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  anonKey: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
};

Deno.serve((req) => handle(req, env));
