// The built website against the CMS (Crumb & Co, the mockups vault): deep links, the markdown body with
// its images, a listing, not found, client navigation and code highlighting. Runs at / and under a sub
// path (playwright.config.ts).
import { expect, test, type Page } from '@playwright/test';

const POST = 'en/journal/our-new-wood-fired-oven';

/** Fails the test on any error the page logs or throws. */
function watchErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});
	return errors;
}

test('a deep link to a post shows its title, its markdown body and its images', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto(POST);
	await expect(page.locator('h1')).toHaveText('Our new wood-fired oven');
	const body = page.locator('[data-view="entry"] .prose');
	await expect(body.locator('h2#what-changed')).toHaveText('What changed');
	// a wikilink to another note is a link to its address on this site
	await expect(body.getByRole('link', { name: 'Focaccia' })).toHaveAttribute('href', /\/en\/recipes\/focaccia$/);
	// the cover loads first; the embedded image has its size against layout shift; both signed
	const cover = page.locator('img[fetchpriority="high"]');
	await expect(cover).toHaveAttribute('src', /\/storage\/v1\/object\/sign\//);
	await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
	const embed = body.locator('img');
	await expect(embed.first()).toHaveAttribute('width', /\d+/);
	await expect(embed.first()).toHaveAttribute('loading', 'lazy');
	expect(errors).toEqual([]);
});

test('a listing shows its posts as cards', async ({ page }) => {
	await page.goto('en/journal');
	await expect(page.locator('h1')).toHaveText('Journal');
	await expect(page.locator('[data-view="listing"] article h2 a').first()).toBeVisible();
	expect(await page.locator('[data-view="listing"] article').count()).toBeGreaterThan(1);
});

test('not found says so, and is not indexed', async ({ page }) => {
	await page.goto('en/no-such-page');
	await expect(page.locator('[data-view="not-found"] h1')).toHaveText('Page not found');
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('navigating by a link renders the next page without a reload', async ({ page }) => {
	await page.goto('en/journal');
	await page.evaluate(() => ((window as { marker?: number }).marker = 1));
	const card = page.locator('[data-view="listing"] article h2 a', { hasText: 'Our new wood-fired oven' });
	await card.click();
	await expect(page).toHaveURL(new RegExp(`${POST}$`));
	await expect(page.locator('h1')).toHaveText('Our new wood-fired oven');
	expect(await page.evaluate(() => (window as { marker?: number }).marker)).toBe(1);
	await page.goBack();
	await expect(page.locator('h1')).toHaveText('Journal');
});

test('a code block is highlighted after the page has painted', async ({ page }) => {
	// Crumb & Co has no code block: the post's answer gets one on its way to the page
	await page.route('**/rest/v1/rpc/cms_resolve', async (route) => {
		if (route.request().method() !== 'POST') return route.continue();
		const response = await route.fetch();
		const answer = JSON.parse(await response.text());
		if (answer.kind === 'entry') answer.entry.body = `${answer.entry.body}\n\n\`\`\`ts\nconst crust: string = 'dark';\n\`\`\`\n`;
		await route.fulfill({ response, json: answer });
	});
	await page.goto(POST);
	const block = page.locator('.prose [data-highlighted] pre.shiki');
	await expect(block).toContainText("const crust: string = 'dark';");
	await expect(block.locator('span[style*="--shiki-light"]').first()).toBeVisible();
	// prefetches may still be on their way through the route
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});
