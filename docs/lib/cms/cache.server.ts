import { cacheLife } from "next/cache";
import type { Root as Hast } from "hast";
import { markdownToHast, type MarkdownLabels } from "@/lib/markdown/hast";
import { cmsSource } from "./source";
import type { CmsSource, LinkRow } from "./types";

// Server mode (Cache Components): CMS reads are cached and refreshed after minutes, so pages prerender
// and still follow a vault sync without a rebuild (the CMS sends no change signal that tags could use).
// Static mode uses cache.static.ts (next.config.ts, turbopack.resolveAlias).
export async function query<K extends keyof CmsSource>(
  name: K,
  ...args: Parameters<CmsSource[K]>
): Promise<Awaited<ReturnType<CmsSource[K]>>> {
  "use cache";
  cacheLife("minutes");
  const fn = cmsSource()[name] as (...a: Parameters<CmsSource[K]>) => ReturnType<CmsSource[K]>;
  return (await fn(...args)) as Awaited<ReturnType<CmsSource[K]>>;
}

/** An entry's body as a hast tree (lib/markdown/hast.ts), cached: the same body and links give the same tree. */
export async function markdown(body: string, links: LinkRow[], labels: MarkdownLabels): Promise<Hast> {
  "use cache";
  cacheLife("max");
  return markdownToHast(body, links, labels);
}
