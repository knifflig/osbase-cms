// Categories under each content base (src/views/scoped.ts): the category tabs of a blog lead to the
// category's page under that blog, which lists only that blog's posts (Crumb & Co: Bread has recipes and
// Journal posts).
import { expect, test } from '@playwright/test';

const cards = '[data-view] article :is(h2, h3) a';

for (const [base, title] of [
	['recipes', 'Recipes'],
	['journal', 'Journal'],
] as const) {
	test(`on ${title}, the Bread tab lists only ${title}'s posts under /en/${base}/categories/bread`, async ({ page }) => {
		await page.goto(`en/${base}`);
		await expect(page.locator('h1')).toHaveText(title);
		const tabs = page.getByRole('navigation', { name: 'Categories' });
		await tabs.getByRole('link', { name: 'Bread', exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`/en/${base}/categories/bread$`));
		await expect(page.locator('h1')).toContainText('Bread');
		await expect(tabs.getByRole('link', { name: 'Bread', exact: true })).toHaveAttribute('aria-current', 'page');
		// the header marks the base's section
		await expect(page.locator('header').getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', /.+/);
		await expect(page.locator(cards).first()).toBeVisible();
		const hrefs = await page.locator(cards).evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
		expect(hrefs.length).toBeGreaterThan(0);
		for (const href of hrefs) expect(href).toMatch(new RegExp(`/en/${base}/`));
		// its own address is canonical (cms_site.url + the address)
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/en/${base}/categories/bread$`));
		// the "All" tab leads back to the overview
		await tabs.getByRole('link', { name: /^All/ }).click();
		await expect(page).toHaveURL(new RegExp(`/en/${base}$`));
	});
}

test('a deep link to a category under a base, and the collection\'s own page lists every base', async ({ page }) => {
	await page.goto('en/recipes/categories/bread');
	await expect(page.locator('h1')).toContainText('Bread');
	await expect(page.locator(cards).first()).toBeVisible();
	for (const href of await page.locator(cards).evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''))) expect(href).toMatch(/\/en\/recipes\//);
	await page.goto('en/categories/bread');
	await expect(page.locator(cards).first()).toBeVisible();
	const all = await page.locator(cards).evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
	expect(all.some((h) => h.includes('/en/recipes/'))).toBe(true);
	expect(all.some((h) => h.includes('/en/journal/'))).toBe(true);
});

test('an unknown category under a base is not found', async ({ page }) => {
	await page.goto('en/recipes/categories/rye');
	await expect(page.locator('[data-view="not-found"] h1')).toHaveText('Page not found');
});
