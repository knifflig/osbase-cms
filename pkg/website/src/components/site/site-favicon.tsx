// The site's favicon (cms_site.favicon), ported from the starter's lib/site/favicon.ts: an image file (a
// cms_media key, signed like every CMS image; an SVG comes as a data: URL, src/media/sign.ts), a URL, or
// an emoji drawn as an SVG. A Lucide icon name gets none here: the starter draws it from lucide-react's
// dynamic imports, a chunk per icon this app does not ship. Written into one <link rel="icon"> of the
// document's head; in the views' chunk, so the first page's JavaScript does not carry it. The header
// mounts it always: when the site's favicon goes away (a live update, another language without one), the
// link it made goes too, or a link that was there before gets its own href back.
import { useEffect } from 'react';
import type { Shell } from '@/cms/contract';
import { useMediaUrl } from '@/media/signer';
import { mediaFor, useQuery } from '@/views/data';
import { isMediaKey } from './site-logo';
import { element } from '@/lib/dom';

type Site = Shell['sites'][number];

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** An emoji (or any short text that is not a name) as an SVG favicon. */
export const emojiFavicon = (text: string): string =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><text x="12" y="12" dy=".35em" text-anchor="middle" font-size="20">${escape(text)}</text></svg>`)}`;

/** The favicon of a value that needs no file: a URL or an emoji; null for a file key, a name or nothing. */
export function faviconOf(value: string | null | undefined): string | null {
	const v = value?.trim();
	if (!v || isMediaKey(v)) return null;
	if (/^(https?:|data:)/i.test(v)) return v;
	if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) return null;
	return emojiFavicon(v);
}

/**
 * Puts `href` into the document's one <link rel="icon"> (made when missing); returns what undoes it:
 * removes the link it made, or gives an existing one its earlier href back.
 */
export function applyFavicon(href: string, doc: Document = document): () => void {
	const found = doc.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
	const link = found ?? element(doc, 'link', { rel: 'icon' });
	if (!found) doc.head.append(link);
	const previous = link.getAttribute('href');
	if (previous !== href) link.setAttribute('href', href);
	return () => {
		if (!found) link.remove();
		else if (previous === null) link.removeAttribute('href');
		else link.setAttribute('href', previous);
	};
}

export function SiteFavicon({ site }: { site: Site | undefined }) {
	const value = site?.favicon?.trim() ?? '';
	if (isMediaKey(value)) return <MediaFavicon value={value} />;
	return <Favicon href={faviconOf(value)} />;
}

function MediaFavicon({ value }: { value: string }) {
	const row = useQuery(() => mediaFor([value])).get(value);
	return <Favicon href={useMediaUrl(row) ?? null} />;
}

function Favicon({ href }: { href: string | null }) {
	useEffect(() => (href ? applyFavicon(href) : undefined), [href]);
	return null;
}
