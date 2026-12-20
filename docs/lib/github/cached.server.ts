import { cacheLife } from "next/cache";
import { fetchStars } from "./stars";

// Server mode (Cache Components): the star count is cached and read again after about a day.
// Static mode uses cached.static.ts (next.config.ts, turbopack.resolveAlias).
export async function templateStars(): Promise<number | null> {
  "use cache";
  cacheLife("days");
  return fetchStars();
}
