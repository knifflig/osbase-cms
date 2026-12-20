// Where the site loads CMS files from: the cms-media edge function (supabase/functions/cms-media), which
// reads them from the CMS's private bucket. NEXT_PUBLIC_CMS_MEDIA_URL names it when it runs elsewhere;
// the default is the function on the Supabase project. next.config.ts checks it at build time and inlines
// the result as CMS_MEDIA_URL ("" when it does not answer: pages show alt text instead of images).
export function cmsMediaBase(env: Record<string, string | undefined> = process.env): string | null {
  const supabase = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const base = env.NEXT_PUBLIC_CMS_MEDIA_URL || (supabase ? `${supabase}/functions/v1/cms-media` : "");
  return base ? base.replace(/\/$/, "") : null;
}

/** A storage key as URL path segments: the slashes stay, everything else is escaped. */
export const encodeKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");
