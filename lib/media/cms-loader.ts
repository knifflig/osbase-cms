"use client";

import type { ImageLoaderProps } from "next/image";

// next/image's loader in both site modes: each srcset width is asked of the cms-media edge function,
// e.g. …/functions/v1/cms-media/<key> -> …/functions/v1/cms-media/<key>?w=640. The function resizes when
// the Supabase project has image transformations and answers the original otherwise. Other images pass
// through unchanged (MediaImage marks them `unoptimized`).
export default function cmsLoader({ src, width }: ImageLoaderProps): string {
  const base = process.env.CMS_MEDIA_URL;
  if (!base || !src.startsWith(`${base}/`)) return src;
  const url = new URL(src);
  url.searchParams.set("w", String(width));
  return url.toString();
}
