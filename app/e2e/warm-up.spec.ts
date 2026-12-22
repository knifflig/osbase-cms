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
	await expect(page.locator('[data-view="entry"] h1')).toBeVisible();
	expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('the images of a warmed page are in before the reader opens it', async ({ page }) => {
	const LISTING = '/en/journal';
	let lastImage = Date.now();
	let images = 0;
	page.on('request', (r) => {
		if (r.resourceType() !== 'image') return;
		lastImage = Date.now();
		images += 1;
	});
	const resolved: string[] = [];
	page.on('request', (r) => {
		if (new URL(r.url()).pathname.endsWith('/rpc/cms_resolve')) resolved.push((r.postDataJSON() as { p_path: string }).p_path);
	});
	await page.goto('en/about');
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	await expect.poll(() => resolved.includes(LISTING), { timeout: 30_000 }).toBe(true);
	// the warm-up's images have come in: it has asked for some (the page's own lead image is one), and
	// then for none for two seconds (or 20 seconds have passed: then the check below says what is missing)
	const start = Date.now();
	await expect.poll(() => (images > 3 && Date.now() - lastImage > 2000) || Date.now() - start > 20_000, { timeout: 45_000, intervals: [250] }).toBe(true);
	await page.locator(`header a[href$="${LISTING}"]`).first().click();
	await expect(page.locator('[data-view="listing"] article').first()).toBeVisible();
	// the next two frames: the cards on screen show their pictures complete, none waits for its URL
	const state = await page.evaluate(
		() =>
			new Promise<{ shown: number; incomplete: string[]; pending: number }>((resolve) =>
				requestAnimationFrame(() =>
					requestAnimationFrame(() => {
						const shown = [...document.querySelectorAll<HTMLImageElement>('[data-view="listing"] article img')].filter((img) => img.getBoundingClientRect().top < innerHeight);
						resolve({ shown: shown.length, incomplete: shown.filter((img) => !(img.complete && img.naturalWidth > 0)).map((img) => img.alt), pending: document.querySelectorAll('[data-view="listing"] [data-media-pending]').length });
					}),
				),
			),
	);
	expect(state.shown).toBeGreaterThan(0);
	expect(state.incomplete).toEqual([]);
	expect(state.pending).toBe(0);
});
