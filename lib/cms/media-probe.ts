import { cmsMediaBase, encodeKey } from "../media/media-base";
import { restSelect } from "../supabase/rest";

// For next.config.ts (build time): whether the cms-media edge function answers, asked for one image the
// CMS publishes. Its address when it does; "" when it does not, with one warning, so the build goes on and
// pages show alt text instead of images. Fixture builds (CMS_SOURCE=fixture) take the address unchecked.
export async function probeMedia(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const base = cmsMediaBase(env);
  if (!base || env.CMS_SOURCE === "fixture") return base ?? "";
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const site = env.CMS_SITE;
  if (!url || !key || !site) return base;
  let status = "no answer";
  try {
    const [image] = await restSelect<{ key: string }>(
      "cms_media",
      `site=eq.${encodeURIComponent(site)}&kind=eq.image&select=key&limit=1`,
      { url, key },
    );
    if (!image) return base; // nothing to show yet
    const response = await fetchImpl(`${base}/${encodeKey(image.key)}`, {
      method: "HEAD",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return base;
    status = `HTTP ${response.status}`;
  } catch (e) {
    status = e instanceof Error ? e.message : status;
  }
  console.warn(
    `cms-media: ${base} does not answer (${status}); pages show alt text instead of images. ` +
      'Install supabase/functions/cms-media (docs/deploy.md, "Images").',
  );
  return "";
}
