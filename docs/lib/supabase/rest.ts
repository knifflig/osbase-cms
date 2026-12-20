// A plain read of the Supabase Data API (PostgREST) with the publishable key, for code that runs before
// the app's modules (next.config.ts, through lib/cms/languages.ts), where supabase-js is not set up.
export async function restSelect<T>(
  view: string,
  query: string,
  { url, key }: { url: string; key: string },
): Promise<T[]> {
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${view}?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!response.ok) throw new Error(`${view} could not be read: HTTP ${response.status}`);
  return (await response.json()) as T[];
}

/** Calls a function of the Data API (POST /rest/v1/rpc/<name>) with the publishable key. */
export async function restRpc<T>(
  name: string,
  args: Record<string, unknown>,
  { url, key }: { url: string; key: string },
): Promise<T> {
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} could not be called: HTTP ${response.status}`);
  return (await response.json()) as T;
}
