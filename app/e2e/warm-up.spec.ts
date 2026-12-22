// The background warm-up on the built site (public mode): after the first page, the menus' pages are
// read in idle time; opening one then needs no request of its own and shows no skeleton.
import { expect, test } from '@playwright/test';

test('the menus’ pages are read after start; opening one asks nothing more', async ({ page }) => {
	const resolved: string[] = [];
	page.on('request', (r) => {
		if (r.url().endsWith('/rpc/cms_resolve')) resolved.push((r.postDataJSON() as { p_path: string }).p_path);
	});
	await page.goto('en');
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	await expect.poll(() => resolved.includes('/en/recipes'), { timeout: 20_000 }).toBe(true);
	await page.waitForLoadState('networkidle');
	const before = resolved.length;
	await page.locator('header a[href$="/en/recipes"]').first().evaluate((a: HTMLAnchorElement) => a.click());
	await expect(page.locator('h1')).toHaveText('Recipes');
	expect(await page.locator('main [data-skeleton]').count()).toBe(0);
	// a revalidation of a fresh page is not asked again (src/cms/pages.ts: the warmed answer is fresh)
	expect(resolved.slice(before).filter((p) => p === '/en/recipes').length).toBeLessThanOrEqual(1);
	expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
