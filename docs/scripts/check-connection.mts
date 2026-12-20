// Checks the Supabase connection outside Next.js: `npm run check:connection`. Loads the env files the way
// Next.js does, prints one line, exits 0 when the API is reachable and accepts the key, 2 otherwise.
import nextEnv from "@next/env";
import { checkConnection, describe } from "../lib/supabase/health";

nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const status = await checkConnection(url && key ? { url, key } : null);
console.log(describe(status));
process.exit(status.state === "ok" ? 0 : 2);
