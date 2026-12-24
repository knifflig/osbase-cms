import { afterEach, describe, expect, it } from 'vitest';
import { applyHead } from './apply';
import type { HeadSpec } from './head';
import { jsonLdText } from './json-ld';

const spec = (over: Partial<HeadSpec> = {}): HeadSpec => ({
	title: 'Post – Site',
	description: 'About the post',
	canonical: 'https://site.example/en/post',
	alternates: [
		{ lang: 'de', href: 'https://site.example/de/post' },
		{ lang: 'en', href: 'https://site.example/en/post' },
	],
	robots: null,
	og: { 'og:title': 'Post', 'og:type': 'article' },
	jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: '</script><b>' },
	feed: { href: 'https://cms.example/rest/v1/rpc/cms_feed?site=s&lang=en', title: 'Site' },
	...over,
});

const head = () => document.head;
afterEach(() => {
	for (const el of head().querySelectorAll('meta,link,script')) el.remove();
});

describe('writing the head', () => {
	it('writes every tag once and updates them in place', () => {
		// a site-level tag the export wrote into index.html is taken over, not doubled
		head().insertAdjacentHTML('beforeend', '<meta name="description" content="site"><meta property="og:title" content="Site">');
		applyHead(spec());
		applyHead(spec({ title: 'Next', description: 'Next one' }));
		expect(document.title).toBe('Next');
		expect(head().querySelectorAll('meta[name="description"]')).toHaveLength(1);
		expect(head().querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Next one');
		expect(head().querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
		expect(head().querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
		expect([...head().querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute('hreflang'))).toEqual(['de', 'en']);
		expect(head().querySelector('link[type="application/rss+xml"]')?.getAttribute('href')).toContain('cms_feed');
		expect(head().querySelector('meta[name="robots"]')).toBeNull();
	});
	it('sets noindex and removes what a page does not have', () => {
		applyHead(spec());
		applyHead(spec({ robots: 'noindex', canonical: null, alternates: [], og: {}, jsonLd: null, description: null }));
		expect(head().querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
		expect(head().querySelector('link[rel="canonical"]')).toBeNull();
		expect(head().querySelector('link[hreflang]')).toBeNull();
		expect(head().querySelector('meta[property^="og:"]')).toBeNull();
		expect(head().querySelector('script[type="application/ld+json"]')).toBeNull();
		expect(head().querySelector('meta[name="description"]')).toBeNull();
	});
	it('escapes JSON-LD so content cannot close the script', () => {
		applyHead(spec());
		const script = head().querySelector('script[type="application/ld+json"]');
		expect(script?.textContent).not.toContain('</script>');
		expect(JSON.parse(script?.textContent ?? '')).toMatchObject({ name: '</script><b>' });
		expect(jsonLdText({ '@context': 'https://schema.org', '@type': 'Thing', name: '<' })).toBe('{"@context":"https://schema.org","@type":"Thing","name":"\\u003c"}');
	});
});
