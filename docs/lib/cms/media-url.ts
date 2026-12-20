import { encodeKey } from "@/lib/media/media-base";
import type { MediaRow } from "./types";

// The URL a browser loads a CMS file from: the cms-media edge function (CMS_MEDIA_URL, set by
// next.config.ts; lib/media/media-base.ts). Without it, only a `download` path below `/object/public/`
// works; other files are not embedded (the page shows their alt text instead). Only the site itself, its
// Supabase project and the media function are loaded from: privacy by default means no request to
// another host (AGENTS.md).
const ownOrigins = () => [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.CMS_MEDIA_URL];

export function isOwnHost(url: string, origins: (string | undefined)[] = ownOrigins()): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const origin = new URL(url).origin;
    return origins.some((o) => !!o && new URL(o).origin === origin);
  } catch {
    return false;
  }
}

export function mediaUrl(
  row: Pick<MediaRow, "key" | "download" | "version">,
  {
    mediaBase = process.env.CMS_MEDIA_URL,
    supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
  }: { mediaBase?: string; supabaseUrl?: string } = {},
): string | null {
  if (mediaBase) {
    const v = row.version?.replace(/"/g, "");
    return `${mediaBase}/${encodeKey(row.key)}${v ? `?v=${encodeURIComponent(v)}` : ""}`;
  }
  if (!row.download || !supabaseUrl || !row.download.includes("/object/public/")) return null;
  return `${supabaseUrl.replace(/\/$/, "")}/${row.download.replace(/^\//, "")}`;
}
