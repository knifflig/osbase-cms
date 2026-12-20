// obase-cms-starter dev router: the edge runtime's main service on the dev stack only (scripts/devstack.sh
// functions installs it as ~/.functions/main when the workspace has none). Like Supabase's self-hosted router
// (docker/volumes/functions/main) it starts /home/deno/functions/<name> for /<name>/..., and checks the JWT when
// VERIFY_JWT is "true", except for the functions in PUBLIC: an <img> sends no token. Those get only PUBLIC_ENV.
// Self-hosted sites keep their own router; docs/deploy.md says what cms-media needs from it.

declare const EdgeRuntime: {
  userWorkers: {
    create(options: Record<string, unknown>): Promise<{ fetch(req: Request): Promise<Response> }>;
  };
};

const PUBLIC = new Set(["cms-media"]);
// all a public function gets of the runtime's environment
const PUBLIC_ENV = new Set(["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_PUBLIC_URL", "DENO_DIR"]);
const verify = Deno.env.get("VERIFY_JWT") === "true";
const secret = Deno.env.get("JWT_SECRET") ?? "";
const utf8 = new TextEncoder();

const json = (status: number, msg: string) =>
  new Response(JSON.stringify({ msg }), { status, headers: { "Content-Type": "application/json" } });

function b64url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function validJwt(token: string): Promise<boolean> {
  try {
    const [h, p, s] = token.split(".");
    if (!h || !p || !s || !secret) return false;
    const header = JSON.parse(new TextDecoder().decode(b64url(h)));
    if (header.alg !== "HS256") return false;
    const key = await crypto.subtle.importKey(
      "raw",
      utf8.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    if (!(await crypto.subtle.verify("HMAC", key, b64url(s), utf8.encode(`${h}.${p}`)))) return false;
    const { exp } = JSON.parse(new TextDecoder().decode(b64url(p)));
    return typeof exp !== "number" || exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const name = new URL(req.url).pathname.split("/")[1] ?? "";
  if (!/^[A-Za-z0-9_-]+$/.test(name) || name === "main") return json(404, "function not found");
  const servicePath = `/home/deno/functions/${name}`;
  try {
    await Deno.stat(servicePath);
  } catch {
    return json(404, "function not found");
  }

  const open = PUBLIC.has(name);
  if (verify && !open && req.method !== "OPTIONS") {
    const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!token || !(await validJwt(token))) return json(401, "invalid JWT");
  }

  const envVars = Object.entries(Deno.env.toObject()).filter(([k]) => !open || PUBLIC_ENV.has(k));
  try {
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath,
      memoryLimitMb: 150,
      workerTimeoutMs: 60_000,
      noModuleCache: false,
      importMapPath: null,
      envVars,
    });
    return await worker.fetch(req);
  } catch (e) {
    return json(500, e instanceof Error ? e.message : "worker failed");
  }
});
