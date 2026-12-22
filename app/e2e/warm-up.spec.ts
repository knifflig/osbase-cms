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
