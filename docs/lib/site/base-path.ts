// The site under a path of its host, such as a GitHub Pages project site (https://owner.github.io/repo):
// the path of the site's URL in the CMS (cms_site.url). next.config.ts passes it to Next.js as `basePath`
// and inlines it as CMS_BASE_PATH. Next.js adds it to next/link, redirect() and its own assets; not to
// plain <a>, meta refresh, _redirects or absolute URLs built here: those go through withBase/absoluteUrl.
// Metadata URLs are joined onto metadataBase's path (next/dist/lib/metadata/resolvers/resolve-url.js), so
// metadataBase is the whole site URL. A site URL without a path: "" and every function returns its input.

/** The base path of a site URL: "" or "/a/b" (leading slash, no trailing one). */
export function basePathOf(siteUrl: string | null | undefined): string {
  if (!siteUrl) return "";
  return new URL(siteUrl).pathname.replace(/\/+$/, "");
}

/** The base path inlined at build ("" without one). */
export const basePath = (): string => process.env.CMS_BASE_PATH ?? "";

/** A root-relative site path ("/en/") with the base path in front; anything else unchanged. */
export function withBase(path: string, base: string = basePath()): string {
  return base && path.startsWith("/") && !path.startsWith("//") ? `${base}${path}` : path;
}

/** The site's root URL, with a trailing slash so relative URLs resolve under it. */
export function siteRoot(siteUrl: string): URL {
  const url = new URL(siteUrl);
  return new URL(`${basePathOf(siteUrl)}/`, url.origin);
}

/** An absolute URL for a root-relative site path ("/en/a/") under the site's URL. */
export function absoluteUrl(path: string, siteUrl: string): string {
  return new URL(withBase(path, basePathOf(siteUrl)), new URL(siteUrl).origin).toString();
}
