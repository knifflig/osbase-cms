// robots.txt: everything but the developer page; the sitemap when the site's origin is known.
export function robotsTxt(siteUrl?: string): string {
  const lines = ["User-agent: *", "Allow: /", "Disallow: /status/"];
  if (siteUrl) lines.push("", `Sitemap: ${new URL("/sitemap.xml", siteUrl)}`);
  return lines.join("\n") + "\n";
}
