// The page header: the cover in a slot left of the title (posts, pages of multipage posts, listings, categories), so the title never moves vertically between a
// blog's "All" and a category or between a post with a cover and one without; the publishing status as a
// badge after the title; and the logo and favicon on a hash-route deep link, as the plugin's local server
// serves the app to a plain browser (config.json with router "hash").
import { expect, test, type Page, type Route } from '@playwright/test';

const CLS_MAX = 0.05;

test.afterEach(async ({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

type Shift = { value: number; sources: string[] };
declare global {
	interface Window {
		__allShifts: Shift[];
	}
}

/** Records every layout shift, also those right after an input (stricter than CLS). */
async function observeShifts(page: Page): Promise<void> {
	await page.addInitScript(() => {
		window.__allShifts = [];
		type LayoutShift = PerformanceEntry & { value: number; sources?: { node: Node | null }[] };
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries() as LayoutShift[]) {
				window.__allShifts.push({ value: entry.value, sources: (entry.sources ?? []).map((s) => (s.node instanceof Element ? `${s.node.tagName}.${String(s.node.className).slice(0, 60)}` : String(s.node?.nodeName))) });
			}
		}).observe({ type: 'layout-shift', buffered: true });
	});
}

/** Goes to a CMS address with a client navigation (the router takes a click on any link of the site). */
async function navigate(page: Page, path: string): Promise<void> {
	await page.evaluate((to) => {
		const a = Object.assign(document.createElement('a'), { href: to });
		document.body.append(a);
		a.click();
		a.remove();
	}, path);
}

/** The title's top on the page (after the header animation), once `title` shows. */
async function titleTop(page: Page, title: string | RegExp): Promise<number> {
	await expect(page.locator('h1')).toContainText(title);
	await page.waitForLoadState('networkidle').catch(() => undefined);
	await page.waitForTimeout(600);
	return page.locator('h1').evaluate((h) => Math.round(h.getBoundingClientRect().top + window.scrollY));
}

const shiftsSince = async (page: Page, from: number) => {
	const all = await page.evaluate(() => window.__allShifts);
	const list = all.slice(from);
	return { cls: list.reduce((s, x) => s + x.value, 0), text: JSON.stringify(list) };
};

for (const [size, viewport] of [
	['mobile', { width: 390, height: 844 }],
	['desktop', { width: 1280, height: 900 }],
] as const) {
	for (const [base, title] of [
		['recipes', 'Recipes'],
		['journal', 'Journal'],
	] as const) {
		test(`${title}: the title stays put between All and Bread, ${size}`, async ({ page }) => {
			await page.setViewportSize(viewport);
			await observeShifts(page);
			await page.goto(`en/${base}`);
			const all = await titleTop(page, title);
			const before = (await page.evaluate(() => window.__allShifts)).length;
			await navigate(page, `en/${base}/categories/bread`);
			expect(await titleTop(page, 'Bread')).toBe(all);
			await expect(page.locator('.cover-slot img')).toBeVisible();
			await navigate(page, `en/${base}`);
			expect(await titleTop(page, title)).toBe(all);
			const { cls, text } = await shiftsSince(page, before);
			expect(cls, text).toBeLessThan(CLS_MAX);
		});
	}

	test(`a post with a cover and one without: the title stays put, ${size}`, async ({ page }) => {
		await page.setViewportSize(viewport);
		await observeShifts(page);
		// Feed your starter has no cover in the seed; Our new wood-fired oven has one
		await page.goto('en/journal/our-new-wood-fired-oven');
		const withCover = await titleTop(page, 'Our new wood-fired oven');
		await expect(page.locator('.cover-slot img')).toBeVisible();
		const before = (await page.evaluate(() => window.__allShifts)).length;
		await navigate(page, 'en/journal/feed-your-starter');
		expect(await titleTop(page, 'Feed your starter')).toBe(withCover);
		await expect(page.locator('.cover-slot')).toHaveCount(0);
		await navigate(page, 'en/journal/our-new-wood-fired-oven');
		expect(await titleTop(page, 'Our new wood-fired oven')).toBe(withCover);
		const { cls, text } = await shiftsSince(page, before);
		expect(cls, text).toBeLessThan(CLS_MAX);
	});
}

test('a page of a multipage post has its cover beside the title, like a single post', async ({ page }) => {
	await page.goto('en/journal/sourdough-course/mix-the-dough');
	await expect(page.locator('h1')).toContainText('Mix the dough');
	await expect(page.locator('article header .cover-slot img')).toBeVisible();
	// the slot's is the page's one lead image: no wide copy of the cover below the title
	await expect(page.locator('img[fetchpriority="high"]')).toHaveCount(1);
});

test('an unpublished entry has its status as a badge after the title, and no banner', async ({ page }) => {
	await page.route('**/rest/v1/rpc/cms_resolve', async (route: Route) => {
		const response = await route.fetch();
		const body = (await response.json()) as { entry?: Record<string, unknown> };
		if (body.entry) Object.assign(body.entry, { published: false, draft: true });
		await route.fulfill({ response, json: body });
	});
	await page.goto('en/journal/feed-your-starter');
	const badge = page.locator('h1 [data-slot="badge"]');
	await expect(badge).toHaveText('Draft');
	await expect(badge).toHaveAttribute('data-status', 'draft');
	await expect(page.locator('[data-preview]')).toHaveCount(0);
	await expect(page.getByText('Not published')).toHaveCount(0);
});

test('a hash-route deep link shows the logo and the favicon', async ({ page }) => {
	// the plugin's local server answers config.json with router "hash" for a plain browser
	await page.route('**/config.json', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, json: { ...((await response.json()) as object), router: 'hash', preview: true } });
	});
	await page.goto('./#/en/categories/bread');
	await expect(page.locator('h1')).toContainText('Bread');
	await page.unroute('**/config.json');
	const logo = page.locator('header a img').first();
	await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
	const icon = page.locator('link[rel="icon"]');
	await expect(icon).toHaveAttribute('href', /.+/);
	// drawn as an image (a fetch of a data: URL answers 200 whatever it holds)
	const width = await icon.evaluate(
		(link: HTMLLinkElement) =>
			new Promise<number>((resolve) => {
				const img = new Image();
				img.onload = () => resolve(img.naturalWidth);
				img.onerror = () => resolve(0);
				img.src = link.href;
			}),
	);
	expect(width).toBeGreaterThan(0);
});
