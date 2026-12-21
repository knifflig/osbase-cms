// The head manager on the built site against the dev stack: a post's tags and hreflang, noindex on not
// found, and none in index.html itself.
import { expect, test } from '@playwright/test';

const POST = '/en/journal/our-new-wood-fired-oven';

test('a post has its title, description, canonical, hreflang, Open Graph, JSON-LD and feed', async ({ page }) => {
	await page.goto(POST);
	const head = page.locator('head');
	await expect(head.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${POST}$`));
	await expect(page).toHaveTitle(/ – /);
	await expect(head.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
	const alternates = await head.locator('link[rel="alternate"][hreflang]').evaluateAll((links) => links.map((l) => [l.getAttribute('hreflang'), new URL(l.getAttribute('href') ?? '').pathname]));
	expect(alternates).toEqual([
		['de', '/de/journal/unser-neuer-holzofen'],
		['en', POST],
		['x-default', POST],
	]);
	await expect(head.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
	await expect(head.locator('meta[property="og:url"]')).toHaveAttribute('content', new RegExp(`${POST}$`));
	const ld = JSON.parse((await head.locator('script[type="application/ld+json"]').textContent()) ?? '{}') as Record<string, unknown>;
	expect(ld).toMatchObject({ '@context': 'https://schema.org', '@type': 'BlogPosting', inLanguage: 'en' });
	await expect(head.locator('link[type="application/rss+xml"]')).toHaveAttribute('href', /\/rest\/v1\/rpc\/cms_feed\?site=.+&lang=en&apikey=/);
	await expect(head.locator('meta[name="robots"]')).toHaveCount(0);
});

test('not found carries noindex, set by the app and not by index.html', async ({ page, request }) => {
	await page.goto('/en/no-such-page');
	await expect(page.locator('head meta[name="robots"]')).toHaveAttribute('content', 'noindex');
	await expect(page.locator('head link[rel="canonical"]')).toHaveCount(0);
	const html = await (await request.get('/en/no-such-page')).text();
	expect(html).not.toContain('noindex');
});

test('another page replaces the head without doubling tags', async ({ page }) => {
	await page.goto(POST);
	await expect(page.locator('head link[hreflang]')).toHaveCount(3);
	await page.goto('/en/journal');
	await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', /\/en\/journal$/);
	await expect(page.locator('head link[rel="canonical"]')).toHaveCount(1);
	await expect(page.locator('head link[hreflang]')).toHaveCount(0);
});
