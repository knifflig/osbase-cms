// Writes a HeadSpec (src/seo/head.ts) into the document's head. Tags of the same name are updated in
// place, so the site-level tags a later export writes into index.html (cms:site-head) are taken over, not
// doubled; a tag the page does not have is removed. The many-valued tags (hreflang alternates) carry
// data-cms-head and are replaced as a group.
import { jsonLdText } from './json-ld';
import type { HeadSpec } from './head';
import { element } from '@/lib/dom';

// one chunk for the head manager: the builder comes with it
export { buildHead } from './head';

const OG_KEYS = ['og:type', 'og:title', 'og:description', 'og:url', 'og:site_name', 'og:locale', 'og:image', 'twitter:card'];

function upsert(doc: Document, selector: string, create: () => HTMLElement, set: ((el: HTMLElement) => void) | null): void {
	const found = doc.head.querySelector<HTMLElement>(selector);
	if (!set) {
		found?.remove();
		return;
	}
	const el = found ?? create();
	set(el);
	if (!found) doc.head.append(el);
}

function meta(doc: Document, attr: 'name' | 'property', key: string, content: string | null): void {
	upsert(
		doc,
		`meta[${attr}="${key}"]`,
		() => element(doc, 'meta'),
		content === null
			? null
			: (el) => {
					el.setAttribute(attr, key);
					el.setAttribute('content', content);
				},
	);
}

function link(doc: Document, selector: string, attrs: Record<string, string> | null): void {
	upsert(doc, selector, () => element(doc, 'link'), attrs && ((el) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v))));
}

export function applyHead(spec: HeadSpec, doc: Document = document): void {
	if (spec.title) doc.title = spec.title;
	meta(doc, 'name', 'description', spec.description);
	meta(doc, 'name', 'robots', spec.robots);
	link(doc, 'link[rel="canonical"]', spec.canonical ? { rel: 'canonical', href: spec.canonical } : null);
	for (const el of doc.head.querySelectorAll('link[rel="alternate"][hreflang]')) el.remove();
	for (const { lang, href } of spec.alternates) {
		const el = element(doc, 'link');
		Object.entries({ rel: 'alternate', hreflang: lang, href, 'data-cms-head': '' }).forEach(([k, v]) => el.setAttribute(k, v));
		doc.head.append(el);
	}
	for (const key of OG_KEYS) meta(doc, key.startsWith('og:') ? 'property' : 'name', key, spec.og[key] ?? null);
	link(doc, 'link[rel="alternate"][type="application/rss+xml"]', spec.feed ? { rel: 'alternate', type: 'application/rss+xml', title: spec.feed.title, href: spec.feed.href } : null);
	upsert(
		doc,
		'script[type="application/ld+json"]',
		() => element(doc, 'script'),
		spec.jsonLd &&
			((el) => {
				el.setAttribute('type', 'application/ld+json');
				el.textContent = jsonLdText(spec.jsonLd as NonNullable<HeadSpec['jsonLd']>);
			}),
	);
}
