import { describe, expect, it } from 'vitest';
import { API_2, API_3 } from '@/cms/naming';
import { feedUrl } from '@/cms/contract';
import type { Resolved } from '@/cms/schemas';
import { config, crumb, crumbShell } from '@/test/cms';
import { absoluteUrl, buildHead, feedHref, titleOf } from './head';

const answers = crumb.resolve as unknown as Record<string, Resolved>;
const POST = '/en/journal/sourdough-course/mix-the-dough';
const href = (p: string) => p;
const head = (path: string, page: Resolved | null = answers[path] ?? { kind: 'not-found' }, lang = 'en') =>
	buildHead({ shell: crumbShell(), lang, path, page, config, href, baseURI: 'https://host.example/' });
const entry = (path: string, over: Record<string, unknown>, extra: Record<string, unknown> = {}): Resolved => {
	const page = answers[path] as Extract<Resolved, { kind: 'entry' }>;
	return { ...page, ...extra, entry: { ...page.entry, ...over } } as Resolved;
};

describe('the head of a page', () => {
	it('gives a post its title, description, canonical, Open Graph and BlogPosting JSON-LD', () => {
		const spec = head(POST);
		expect(spec.title).toBe('Mix the dough – Crumb & Co');
		expect(spec.canonical).toBe(`https://crumb.example${POST}`);
		expect(spec.robots).toBeNull();
		expect(spec.description).toBeTruthy();
		expect(spec.og).toMatchObject({ 'og:type': 'article', 'og:title': 'Mix the dough', 'og:url': `https://crumb.example${POST}`, 'og:site_name': 'Crumb & Co', 'og:locale': 'en' });
		// a media key is no URL a crawler can load: no og:image until the export writes one
		expect(spec.og['og:image']).toBeUndefined();
		expect(spec.jsonLd).toMatchObject({ '@type': 'BlogPosting', headline: 'Mix the dough', inLanguage: 'en', author: [{ '@type': 'Person', name: 'Mia Baker', url: 'https://crumb.example/en/authors/mia-baker' }] });
		// one language: no alternates
		expect(spec.alternates).toEqual([]);
	});
	it('gives a translated home page hreflang alternates with x-default and WebSite JSON-LD', () => {
		const spec = head('/en');
		expect(spec.alternates).toEqual([
			{ lang: 'de', href: 'https://crumb.example/de' },
			{ lang: 'en', href: 'https://crumb.example/en' },
			{ lang: 'x-default', href: 'https://crumb.example/en' },
		]);
		expect(spec.jsonLd).toMatchObject({ '@type': 'WebSite', name: 'Crumb & Co', inLanguage: 'en', url: 'https://crumb.example/en' });
	});
	it('gives a collection entry under a content base its own address as canonical, without alternates', () => {
		const path = '/en/journal/categories/bread';
		const page = entry('/en', { area: 'collection', path: '/en/categories/bread', canonical: '/en/categories/bread' }, { scope: { base: 'posts', overview: '/en/journal', path, target: '/en/categories/bread' } });
		const spec = head(path, page);
		expect(spec.canonical).toBe(`https://crumb.example${path}`);
		expect(spec.alternates).toEqual([]);
	});
	it('gives a collection entry under a content base the translations under the same base as alternates', () => {
		const path = '/en/journal/categories/bread';
		const scope = { base: 'posts', overview: '/en/journal', path, target: '/en/categories/bread', translations: { en: path, de: '/de/journal/kategorien/brot' } };
		const page = entry('/en', { area: 'collection', path: '/en/categories/bread', translations: { de: '/de/kategorien/brot' } }, { scope });
		expect(head(path, page).alternates).toEqual(
			expect.arrayContaining([
				{ lang: 'de', href: 'https://crumb.example/de/journal/kategorien/brot' },
				{ lang: 'en', href: `https://crumb.example${path}` },
			]),
		);
	});
	it('links the feed of the page language (the contract feedUrl)', () => {
		expect(head('/en').feed?.href).toBe(feedUrl(config.supabaseUrl, config.key, config, 'en'));
		for (const naming of [API_2, API_3]) {
			const vault = { vaultId: 's t', naming };
			expect(feedHref('https://x.example', 'k&y', vault, 'de')).toBe(feedUrl('https://x.example', 'k&y', vault, 'de'));
		}
		expect(feedHref('https://x.example', 'k', { vaultId: 'v', naming: API_3 }, 'de')).toBe('https://x.example/rest/v1/rpc/cms_feed?vault_id=v&lang=de&apikey=k');
	});
	it('sets noindex on not found, sign-in, redirects and while nothing is loaded', () => {
		expect(head('/en/nope').robots).toBe('noindex');
		expect(head('/en/nope').canonical).toBeNull();
		expect(head('/en/members', { kind: 'login-required' }).robots).toBe('noindex');
		expect(head('/old', { kind: 'redirect', to_path: '/en', status: 301 }).robots).toBe('noindex');
		expect(head('/en', null).robots).toBe('noindex');
	});
	it('sets noindex on noindex entries, drafts, members-only pages and shared drafts', () => {
		expect(head(POST, entry(POST, { noindex: true })).robots).toBe('noindex');
		expect(head(POST, entry(POST, { published: false })).robots).toBe('noindex');
		expect(head(POST, entry(POST, { access: 'members' })).robots).toBe('noindex');
		expect(head(POST, entry(POST, {}, { shared: true })).robots).toBe('noindex');
	});
	it('takes the entry canonical and an image URL', () => {
		const spec = head(POST, entry(POST, { canonical: 'https://elsewhere.example/a', og_image: 'https://img.example/a.jpg' }));
		expect(spec.canonical).toBe('https://elsewhere.example/a');
		expect(spec.og['og:image']).toBe('https://img.example/a.jpg');
		expect(spec.og['twitter:card']).toBe('summary_large_image');
	});
	it('describes a listing and indexes it', () => {
		const spec = head('/en/journal');
		expect(spec.robots).toBeNull();
		expect(spec.canonical).toBe('https://crumb.example/en/journal');
		expect(spec.og['og:type']).toBe('website');
	});
	it('makes addresses absolute under the site URL (a path kept) or this document', () => {
		expect(absoluteUrl('https://a.example/sub', '/en/x', href, 'https://h.example/')).toBe('https://a.example/sub/en/x');
		expect(absoluteUrl(null, '/en/x', (p) => `/base${p}`, 'https://h.example/base/')).toBe('https://h.example/base/en/x');
	});
	it('gives no canonical, og:url or hreflang in hash mode without a site URL (no #/ URLs)', () => {
		const shell = crumbShell();
		const noUrl = { ...shell, sites: shell.sites.map((site) => ({ ...site, url: null })) };
		const spec = buildHead({ shell: noUrl, lang: 'en', path: '/en', page: answers['/en'] ?? null, config, href: (p) => `/#${p}`, baseURI: 'https://host.example/' });
		expect(spec.canonical).toBeNull();
		expect(spec.og['og:url']).toBeUndefined();
		expect(spec.alternates).toEqual([]);
		expect(JSON.stringify(spec)).not.toContain('#/');
		// history mode without a site URL: this document's address
		expect(buildHead({ shell: noUrl, lang: 'en', path: '/en', page: answers['/en'] ?? null, config, href, baseURI: 'https://host.example/' }).canonical).toBe('https://host.example/en');
	});
	it('titles a page with its meta title and the site', () => {
		expect(titleOf(crumbShell(), 'en', entry(POST, { meta_title: 'Dough' }))).toBe('Dough – Crumb & Co');
		expect(titleOf(crumbShell(), 'en', { kind: 'not-found' })).toBe('Crumb & Co');
	});
});
