import type { JsonValue } from "flags";
import type { Flag } from "flags/next";

// Reads a flag in either site mode.
// - server: `await flag()`, the SDK's App Router call. It reads the request (overrides from the Flags
//   Explorer cookie), so the caller sits inside <Suspense> when Cache Components are on.
// - static: there is no request, and next/headers would fail the export. `flag.run()` with a request
//   built here is the SDK's own way to evaluate without next/headers: it is decided once, at build time.
const buildRequest = () => new Request("http://localhost/");

export async function getFlag<T extends JsonValue>(f: Flag<T>, mode = process.env.SITE_MODE): Promise<T> {
  if (mode === "server") return (f as () => Promise<T>)();
  return f.run({ identify: undefined, request: buildRequest() });
}
