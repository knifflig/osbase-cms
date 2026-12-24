// Structured data (schema.org) as JSON-LD for a page: WebSite on a language's home page, BlogPosting on a
// content entry, WebPage on any other entry. Ported from the starter's components/json-ld.tsx (the
// escaping) and app/[locale]/[[...slug]]/page.tsx (WebSiteJsonLd), without schema-dts: the shapes are
// written out here.
import type { EntryRow } from '@/cms/schemas';

export type JsonLd = Record<string, unknown> & { '@context': 'https://schema.org'; '@type': string };

type Site = { title: string | null; description: string | null };

/** JSON for a <script type="application/ld+json">: `<` escaped, so content can never close the script tag. */
export function jsonLdText(data: JsonLd): string {
	return JSON.stringify(data).replace(/</g, '\\u003c');
}

const compact = <T extends Record<string, unknown>>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length))) as T;

export function websiteLd(site: Site, lang: string, url: string | null): JsonLd {
	return compact({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.title, description: site.description, inLanguage: lang, url });
}

/** An entry's JSON-LD; `toUrl` makes an address absolute, `image` is the social image's URL if it has one. */
export function entryLd(entry: EntryRow, url: string | null, image: string | null, toUrl: (path: string) => string | null): JsonLd {
	const authors = (entry.relations?.authors ?? []).map((a) => compact({ '@type': 'Person', name: a.title, url: a.path ? toUrl(a.path) : null }));
	if (entry.area === 'content') {
		return compact({
			'@context': 'https://schema.org',
			'@type': 'BlogPosting',
			headline: entry.meta_title || entry.title,
			description: entry.description ?? entry.excerpt,
			datePublished: entry.date,
			dateModified: entry.updated ?? entry.date,
			inLanguage: entry.lang,
			url,
			mainEntityOfPage: url,
			image,
			author: authors,
			keywords: entry.tags?.join(', ') || null,
			wordCount: entry.word_count,
		});
	}
	return compact({ '@context': 'https://schema.org', '@type': 'WebPage', name: entry.meta_title || entry.title, description: entry.description ?? entry.excerpt, inLanguage: entry.lang, url, image });
}
