// Is the Supabase API reachable, and does it accept our key? Deliberately schema-free: it asks the
// Auth service's health endpoint through the API gateway, which answers 200 for a valid key and 401
// for a wrong one. The Data API root is not used: it is 403 for the publishable key.
// No `server-only` import: scripts/check-connection.ts runs this outside Next.js.

export type SupabaseConfig = { url: string; key: string };

export type ConnectionStatus =
  | { state: "not-configured" }
  | { state: "ok"; host: string; authVersion: string | null; checkedAt: string }
  | { state: "key-rejected"; host: string; httpStatus: number; checkedAt: string }
  | { state: "unexpected"; host: string; httpStatus: number; checkedAt: string }
  | { state: "unreachable"; host: string; error: string; checkedAt: string };

export async function checkConnection(
  config: SupabaseConfig | null,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<ConnectionStatus> {
  if (!config) return { state: "not-configured" };
  const host = new URL(config.url).host;
  // the time is read after the request: under Cache Components (server mode) a clock read before any
  // request-time data fails the prerender
  let response: Response;
  try {
    response = await fetchImpl(new URL("/auth/v1/health", config.url), {
      headers: { apikey: config.key },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const checkedAt = new Date().toISOString();
    return {
      state: "unreachable",
      host,
      error: error instanceof Error ? error.message : String(error),
      checkedAt,
    };
  }
  const checkedAt = new Date().toISOString();
  if (response.status === 401 || response.status === 403) {
    return { state: "key-rejected", host, httpStatus: response.status, checkedAt };
  }
  if (!response.ok) return { state: "unexpected", host, httpStatus: response.status, checkedAt };
  const body = (await response.json().catch(() => null)) as { version?: unknown } | null;
  return {
    state: "ok",
    host,
    authVersion: typeof body?.version === "string" ? body.version : null,
    checkedAt,
  };
}

export function describe(status: ConnectionStatus): string {
  switch (status.state) {
    case "not-configured":
      return "Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)";
    case "ok":
      return `Supabase reachable at ${status.host}, key accepted (Auth ${status.authVersion ?? "unknown version"})`;
    case "key-rejected":
      return `Supabase at ${status.host} rejected the key (HTTP ${status.httpStatus})`;
    case "unexpected":
      return `Supabase at ${status.host} answered HTTP ${status.httpStatus}`;
    case "unreachable":
      return `Supabase at ${status.host} is unreachable: ${status.error}`;
  }
}
