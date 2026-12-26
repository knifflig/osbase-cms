// What the head of a page holds, worked out from the resolved page and the shell (pure; src/seo/apply.ts
// writes it into the document). Ported from the starter's generateMetadata (app/[locale]/[[...slug]]/page.tsx)
// and alternates (lib/i18n/alternates.ts):
// - title, meta description (the entry's, else the listing's, else the site's)
// - canonical: the entry's `canonical`, else cms_site.url + the address (the document's URL without one);
//   a base-scoped collection entry (src/cms/scope.ts) always its own address
// - hreflang alternates from `translations` (+ x-default: the main language's version)
// - Open Graph and JSON-LD
// - robots noindex: entry.noindex, not published (an editor's draft), a shared draft, a members-only
//   page, not found, sign-in, redirect. Never in index.html itself.
// - the RSS feed of the page's language (cms_feed)
import { vaultQuery, type Vault } from '@/cms/naming';
import type { Config } from '@/boot/config';
import type { Shell } from '@/cms/contract';
import type { Resolved } from '@/cms/schemas';
import { scopeOf } from '@/cms/scope';
import { mainSite, siteFor } from '@/cms/site';
import { entryLd, websiteLd, type JsonLd } from './json-ld';

export type HeadSpec = {
	title: string;
	description: string | null;
	canonical: string | null;
	alternates: { lang: string; href: string }[];
	robots: string | null;
	/** Open Graph (og:*) and Twitter card properties, by name */
	og: Record<string, string>;
	jsonLd: JsonLd | null;
	feed: { href: string; title: string } | null;
};

export type HeadInput = {
	shell: Shell;
	lang: string;
	path: string;
	page: Resolved | null;
	config: Pick<Config, 'supabaseUrl' | 'key' | 'vaultId' | 'naming'>;
	/** the address of a CMS path on this host (the router's href) */
	href: (path: string) => string;
	baseURI: string;
};

/**
 * The contract's feedUrl (src/cms/contract.ts), written out again: importing it from here would keep it in
 * the first page's chunk (the contract module lives there). head.test.ts checks both give the same URL.
 */
export const feedHref = (supabaseUrl: string, key: string, vault: Vault, lang: string): string =>
	`${supabaseUrl}/rest/v1/rpc/cms_feed?${vaultQuery(vault)}&lang=${encodeURIComponent(lang)}&apikey=${encodeURIComponent(key)}`;

const isUrl = (value: string | null | undefined): value is string => !!value && /^https?:\/\//.test(value);

/** The title of a page: its own (meta title first) and the site's, or the site's alone. */
export function titleOf(shell: Shell, lang: string, page: Resolved | null): string {
	const site = siteFor(shell, lang)?.title ?? '';
	const own = page?.kind === 'entry' ? page.entry.meta_title || page.entry.title : page?.kind === 'listing' ? page.title : null;
	return own && own !== site ? `${own} – ${site}` : site;
}

/**
 * A CMS address as an absolute URL: under cms_site.url (with a path kept), else under this document. null
 * in hash mode without a site URL: a `#/` address is no URL a search engine indexes, so the page gets no
 * canonical, og:url or hreflang alternates instead.
 */
export function absoluteUrl(siteUrl: string | null | undefined, path: string, href: (path: string) => string, baseURI: string): string | null {
	if (siteUrl) {
		try {
			return new URL(path.replace(/^\/+/, ''), siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`).href;
		} catch {
			// not a URL: fall back to this document's address
		}
	}
	const own = href(path);
	return own.includes('#') ? null : new URL(own, baseURI).href;
}

export function buildHead({ shell, lang, path, page, config, href, baseURI }: HeadInput): HeadSpec {
	const site = siteFor(shell, lang);
	const main = mainSite(shell);
	const toUrl = (p: string) => absoluteUrl(site?.url ?? main?.url, p, href, baseURI);
	const title = titleOf(shell, lang, page);
	const siteTitle = site?.title ?? '';
	const feed = { href: feedHref(config.supabaseUrl, config.key, config, lang), title: siteTitle };
	const base: HeadSpec = { title, description: null, canonical: null, alternates: [], robots: 'noindex', og: {}, jsonLd: null, feed };
	if (page?.kind === 'entry') {
		const e = page.entry;
		const shared = (page as { shared?: unknown }).shared === true;
		const membersOnly = (e as { access?: unknown }).access === 'members';
		// a collection entry under a content base (src/cms/scope.ts) is a page of its own: its own address,
		// and its translations under the same base (src/views/scoped.ts)
		const scope = scopeOf(page);
		const canonical = scope ? toUrl(path) : isUrl(e.canonical) ? e.canonical : toUrl(e.canonical || path);
		const versions: Record<string, string> = { ...(scope ? (scope.translations ?? {}) : (e.translations ?? {})), [page.lang]: path };
		const description = e.description ?? e.excerpt ?? site?.description ?? null;
		const imageKey = e.og_image ?? e.cover;
		const image = isUrl(imageKey) ? imageKey : null;
		const home = site?.home_path === path;
		return {
			...base,
			description,
			canonical,
			alternates: alternatesOf(versions, main?.lang, toUrl),
			robots: e.noindex || !e.published || shared || membersOnly ? 'noindex' : null,
			og: og({ type: e.area === 'content' ? 'article' : 'website', title: e.meta_title || e.title, description, url: canonical, site: siteTitle, lang: page.lang, image }),
			jsonLd: home ? websiteLd({ title: site?.title ?? null, description: site?.description ?? null }, page.lang, canonical) : entryLd(e, canonical, image, toUrl),
		};
	}
	if (page?.kind === 'listing') {
		const url = toUrl(path);
		const description = page.description ?? site?.description ?? null;
		return {
			...base,
			description,
			canonical: url,
			alternates: alternatesOf({ [page.lang]: path }, main?.lang, toUrl),
			robots: null,
			og: og({ type: 'website', title: page.title ?? siteTitle, description, url, site: siteTitle, lang: page.lang, image: null }),
		};
	}
	// not found, sign-in, a redirect, or still loading: noindex, nothing to share
	return base;
}

function alternatesOf(versions: Record<string, string>, mainLang: string | undefined, toUrl: (p: string) => string | null) {
	const list = Object.entries(versions)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([lang, p]) => ({ lang, href: toUrl(p) }));
	const fallback = mainLang ? versions[mainLang] : undefined;
	// one language alone needs no alternates, and addresses that are no URLs give none
	if (list.length < 2 || list.some((a) => a.href === null)) return [];
	if (fallback) list.push({ lang: 'x-default', href: toUrl(fallback) });
	return list as { lang: string; href: string }[];
}

function og(v: { type: string; title: string; description: string | null; url: string | null; site: string; lang: string; image: string | null }): Record<string, string> {
	const out: Record<string, string> = { 'og:type': v.type, 'og:title': v.title, 'og:locale': v.lang.replace('-', '_') };
	if (v.url) out['og:url'] = v.url;
	if (v.site) out['og:site_name'] = v.site;
	if (v.description) out['og:description'] = v.description;
	if (v.image) {
		out['og:image'] = v.image;
		out['twitter:card'] = 'summary_large_image';
	}
	return out;
}
