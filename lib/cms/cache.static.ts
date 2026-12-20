import type { Root as Hast } from "hast";
import { markdownToHast, type MarkdownLabels } from "@/lib/markdown/hast";
import { cmsSource } from "./source";
import type { CmsSource, LinkRow } from "./types";

// Static mode: every query runs at build time, once per page; nothing to cache across requests.
// next.config.ts points `@/lib/cms/cache` here or at cache.server.ts, by SITE_MODE.
export async function query<K extends keyof CmsSource>(
  name: K,
  ...args: Parameters<CmsSource[K]>
): Promise<Awaited<ReturnType<CmsSource[K]>>> {
  const fn = cmsSource()[name] as (...a: Parameters<CmsSource[K]>) => ReturnType<CmsSource[K]>;
  return (await fn(...args)) as Awaited<ReturnType<CmsSource[K]>>;
}

/** An entry's body as a hast tree (lib/markdown/hast.ts). */
export async function markdown(body: string, links: LinkRow[], labels: MarkdownLabels): Promise<Hast> {
  return markdownToHast(body, links, labels);
}
