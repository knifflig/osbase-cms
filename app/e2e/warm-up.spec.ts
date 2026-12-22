// The background warm-up on the built site (public mode): after the first page, the menus' pages are
// read in idle time, with their views' own reads; opening one then shows it at once, without a skeleton.
// The footer's pages are below the fold, so link prefetching (links in the viewport) never asks for them:
// only the warm-up does.
import { expect, test } from '@playwright/test';

const TARGET = '/en/contact';

test('a menu page below the fold is read, with its sub-pages, before the reader opens it', async ({ page }) => {
	const resolved: string[] = [];
	const subPages: string[] = [];
	page.on('request', (r) => {
		const url = new URL(r.url());
		if (url.pathname.endsWith('/rpc/cms_resolve')) resolved.push((r.postDataJSON() as { p_path: string }).p_path);
		if (url.pathname.endsWith('/cms_entries') && url.searchParams.get('area') === 'eq.page') subPages.push(url.searchParams.get('parent') ?? '');
	});
	await page.goto('en');
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	const link = page.locator(`footer a[href$="${TARGET}"]`).first();
	expect(await link.evaluate((a) => a.getBoundingClientRect().top > innerHeight)).toBe(true);
	// the page's answer and a read of its view (its sub-pages) come in before any click
	await expect.poll(() => resolved.includes(TARGET), { timeout: 30_000 }).toBe(true);
	await expect.poll(() => subPages.includes(`eq.${TARGET}`), { timeout: 30_000 }).toBe(true);
	await page.waitForLoadState('networkidle');
	await link.evaluate((a: HTMLAnchorElement) => a.click());
	await expect(page).toHaveURL(new RegExp(`${TARGET}$`));
	expect(await page.locator('main [data-skeleton]').count()).toBe(0);
	// the title block's h1, or the note's own # (both while the site shows titles)
	await expect(page.locator('[data-view="entry"] h1').first()).toBeVisible();
	expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('the images of a warmed page are in before the reader opens it', async ({ page }) => {
	const LISTING = '/en/journal';
	// the network's view, whatever the viewport and lazy loading: each image asked for, and how it ended
	const asked = new Map<string, 'open' | 'done' | 'failed'>();
	let last = Date.now();
	let clicked = false;
	const after = new Set<string>();
	page.on('request', (r) => {
		if (r.resourceType() !== 'image') return;
		if (clicked) after.add(r.url());
		else asked.set(r.url(), 'open');
		last = Date.now();
	});
	page.on('requestfinished', (r) => {
		if (!clicked && asked.has(r.url())) asked.set(r.url(), 'done');
	});
	page.on('requestfailed', (r) => {
		if (!clicked && asked.has(r.url())) asked.set(r.url(), 'failed');
	});
	const resolved: string[] = [];
	page.on('request', (r) => {
		if (new URL(r.url()).pathname.endsWith('/rpc/cms_resolve')) resolved.push((r.postDataJSON() as { p_path: string }).p_path);
	});
	await page.goto('en/about');
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	await expect.poll(() => resolved.includes(LISTING), { timeout: 30_000 }).toBe(true);
	// the warm-up's images are in: every one asked for has ended, and none was asked for in two seconds
	const states = () => [...asked.values()];
	const quiet = () => asked.size > 0 && !states().includes('open') && Date.now() - last > 2000;
	const until = Date.now() + 30_000;
	while (!quiet()) {
		if (Date.now() > until) {
			const open = [...asked].filter(([, state]) => state === 'open').length;
			throw new Error(`the warm-up's images did not settle in 30 s: ${asked.size} asked for, ${open} still loading, the last ${Math.round((Date.now() - last) / 1000)} s ago`);
		}
		await page.waitForTimeout(250);
	}
	const warmed = new Set([...asked].filter(([url]) => url.includes('/storage/v1/object/')).map(([url]) => url));
	expect([...asked].filter(([, state]) => state === 'failed').map(([url]) => new URL(url).pathname), 'images that failed to load').toEqual([]);
	expect(warmed.size, 'Storage images the warm-up loaded').toBeGreaterThan(1);
	clicked = true;
	await page.locator(`header a[href$="${LISTING}"]`).first().click();
	await expect(page.locator('[data-view="listing"] article').first()).toBeVisible();
	// none of the cards waits for its URL, they render the URLs the warm-up loaded (read from the DOM,
	// whether on screen or not), and no image the warm-up loaded is fetched again
	expect(await page.locator('[data-view="listing"] [data-media-pending]').count(), 'cards waiting for their URL').toBe(0);
	const cards = await page.locator('[data-view="listing"] article img').evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).src));
	expect(cards.length).toBeGreaterThan(0);
	// (no URLs in the messages: they carry the signature)
	expect(warmed.has(cards[0] ?? ''), 'the first card’s picture was loaded by the warm-up').toBe(true);
	await page.waitForTimeout(500);
	expect([...after].filter((url) => warmed.has(url)).map((url) => new URL(url).pathname), 'warmed images fetched again').toEqual([]);
});
