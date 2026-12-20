import { fetchStars } from "./stars";

// Static mode: read once per build worker, not once per page (GitHub allows 60 unauthenticated requests an
// hour). next.config.ts points `@/lib/github/cached` here or at cached.server.ts, by SITE_MODE.
let stars: Promise<number | null> | undefined;

export function templateStars(): Promise<number | null> {
  stars ??= fetchStars();
  return stars;
}
