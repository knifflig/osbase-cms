import { connection } from "next/server";
import { checkConnection } from "@/lib/supabase/health";
import { supabaseConfig } from "@/lib/supabase/config";

// Server mode only (.server.ts, see next.config.ts): the Supabase connection, checked per request.
export async function GET() {
  await connection();
  const status = await checkConnection(supabaseConfig());
  return Response.json(status, { status: status.state === "ok" ? 200 : 503 });
}
