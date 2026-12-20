import dynamicIconImports from "lucide-react/dynamicIconImports";

type IconNode = [string, Record<string, string>][];

const svg = (body: string, attrs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${attrs}>${body}</svg>`;
const dataUrl = (markup: string) => `data:image/svg+xml,${encodeURIComponent(markup)}`;
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** An emoji (or any short text that is not a name) as an SVG favicon. */
export function emojiFavicon(text: string): string {
  return dataUrl(
    svg(`<text x="12" y="12" dy=".35em" text-anchor="middle" font-size="20">${escape(text)}</text>`),
  );
}

/** A Lucide icon's node list as an SVG favicon in the icon's own stroke style, ink on a light tab bar and
 * light on a dark one. */
export function iconFavicon(node: IconNode): string {
  const body = node
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => ` ${k}="${escape(String(v))}"`)
        .join("");
      return `<${tag}${a}/>`;
    })
    .join("");
  const style = "<style>svg{color:#111}@media (prefers-color-scheme:dark){svg{color:#eee}}</style>";
  return dataUrl(
    svg(
      style + body,
      ` fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`,
    ),
  );
}

const isUrl = (v: string) => /^(https?:|data:)/i.test(v);
const isName = (v: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

/**
 * The favicon's address from cms_site.favicon: an image file (a cms_media key, resolved by `fileUrl`),
 * a URL, a Lucide icon name ("globe-check") or an emoji. Null when there is none or it cannot be shown;
 * the site then serves public/favicon.ico.
 */
export async function faviconHref(
  value: string | null | undefined,
  fileUrl: (key: string) => Promise<string | null>,
): Promise<string | null> {
  const v = value?.trim();
  if (!v) return null;
  if (isUrl(v)) return v;
  if (v.includes("/")) return fileUrl(v);
  if (isName(v)) {
    const load = (dynamicIconImports as Record<string, (() => Promise<unknown>) | undefined>)[v];
    if (!load) return null;
    const mod = (await load()) as { __iconData?: { node: IconNode } };
    return mod.__iconData ? iconFavicon(mod.__iconData.node) : null;
  }
  return emojiFavicon(v);
}
