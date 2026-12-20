import { getPathname } from "@/i18n/navigation";

type Href = Parameters<typeof getPathname>[0]["href"];

// getPathname for plain <a>, meta refresh and the sitemap. The site runs with trailingSlash: true, but
// next-intl prefixes the home page as "/en" (next/link adds the slash itself; these places do not).
export function localePath(locale: string, href: Href = "/"): string {
  const path = getPathname({ href, locale });
  return /[/?#]/.test(path.slice(-1)) || path.includes("?") || path.includes("#") ? path : `${path}/`;
}
