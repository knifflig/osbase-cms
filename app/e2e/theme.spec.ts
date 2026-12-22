// The site's theme (cms_shell's theme_css) reaches every surface, not only the header: a theme that sets
// every colour token and every face changes the computed colours and fonts of the page's body, main, the
// cards, the markdown body and its links, the footer and the buttons. The shell's answer gets the theme on
// its way to the page, so the test needs no theme in the CMS.
import { expect, test, type Page } from '@playwright/test';

const POST = 'en/journal/our-new-wood-fired-oven';
const MEMBERS = 'en/journal/croissants';

// distinct colours, none of them in the default palette
const COLOURS = {
	ground: 'rgb(255, 243, 214)',
	ink: 'rgb(90, 0, 0)',
	'ink-muted': 'rgb(122, 58, 0)',
	signal: 'rgb(0, 160, 0)',
	rule: 'rgb(255, 0, 255)',
	raised: 'rgb(208, 240, 255)',
	primary: 'rgb(0, 0, 192)',
	'primary-foreground': 'rgb(255, 255, 0)',
};
const FONTS = { 'font-display': '"Display Probe"', 'font-body': '"Body Probe"', 'font-code': '"Code Probe"', 'font-ui': '"Ui Probe"' };
const THEME = `:root{${Object.entries({ ...COLOURS, ...FONTS })
	.map(([k, v]) => `--${k}:${v}`)
	.join(';')};--radius:0px}`;

/** Serves every cms_shell answer with THEME as its theme_css, and adds an inline code span to entries. */
async function themed(page: Page) {
	await page.route('**/rest/v1/rpc/cms_shell', async (route) => {
		const response = await route.fetch();
		const answer = JSON.parse(await response.text());
		await route.fulfill({ response, json: { ...answer, theme_css: THEME } });
	});
	await page.route('**/rest/v1/rpc/cms_resolve', async (route) => {
		if (route.request().method() !== 'POST') return route.continue();
		const response = await route.fetch();
		const answer = JSON.parse(await response.text());
		if (answer.kind === 'entry') answer.entry.body = `${answer.entry.body}\n\nBake at \`250 °C\`.\n`;
		await route.fulfill({ response, json: answer });
	});
}

// prefetches and the warm-up may still be on their way through the routes
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

const style = (page: Page, selector: string, property: string) =>
	page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

test('a theme colours every surface: body, main, markdown, links, footer', async ({ page }) => {
	await themed(page);
	await page.goto(POST);
	await expect(page.locator('[data-view="entry"] .prose p').first()).toBeVisible();
	expect(await style(page, 'body', 'background-color')).toBe(COLOURS.ground);
	expect(await style(page, 'body', 'color')).toBe(COLOURS.ink);
	expect(await style(page, 'header', 'background-color')).toBe(COLOURS.ground);
	expect(await style(page, 'main', 'color')).toBe(COLOURS.ink);
	expect(await style(page, 'main h1', 'color')).toBe(COLOURS.ink);
	expect(await style(page, '.prose p', 'color')).toBe(COLOURS.ink);
	expect(await style(page, '.prose code', 'background-color')).toBe(COLOURS.raised);
	// the post's facts beside the title, in the muted ink
	expect(await style(page, '[data-view="entry"] aside', 'color')).toBe(COLOURS['ink-muted']);
	const link = page.locator('.prose a', { hasText: 'Focaccia' }).first();
	expect(await link.evaluate((a) => getComputedStyle(a).color)).toBe(COLOURS.ink);
	await link.hover();
	await expect.poll(() => link.evaluate((a) => getComputedStyle(a).color)).toBe(COLOURS.signal);
	expect(await style(page, 'footer', 'border-top-color')).toBe(COLOURS.rule);
	expect(await style(page, 'footer', 'color')).toBe(COLOURS.ink);
	expect(await style(page, 'footer nav a', 'color')).toBe(COLOURS['ink-muted']);
	expect(await style(page, 'header', 'border-bottom-color')).toBe(COLOURS.rule);
});

test('a theme colours the cards of a listing', async ({ page }) => {
	await themed(page);
	await page.goto('en/journal');
	const card = page.locator('[data-view="listing"] article').first();
	await expect(card.locator('h2 a')).toBeVisible();
	expect(await card.locator('h2 a').evaluate((a) => getComputedStyle(a).color)).toBe(COLOURS.ink);
	expect(await card.locator('p').last().evaluate((p) => getComputedStyle(p).color)).toBe(COLOURS['ink-muted']);
	// the cover's well
	expect(await card.locator('div.bg-raised').first().evaluate((d) => getComputedStyle(d).backgroundColor)).toBe(COLOURS.raised);
	expect(await card.locator('div.bg-raised').first().evaluate((d) => getComputedStyle(d).borderTopLeftRadius)).toBe('0px');
});

test('a theme marks the current category tab in the signal colour', async ({ page }) => {
	await themed(page);
	await page.goto('en/recipes');
	const current = page.locator('[data-view="listing"] nav a[aria-current="page"]');
	await expect(current).toBeVisible();
	expect(await current.evaluate((a) => getComputedStyle(a).borderBottomColor)).toBe(COLOURS.signal);
	expect(await current.evaluate((a) => getComputedStyle(a).color)).toBe(COLOURS.ink);
	const other = page.locator('[data-view="listing"] nav a:not([aria-current])').first();
	expect(await other.evaluate((a) => getComputedStyle(a).color)).toBe(COLOURS['ink-muted']);
});

test('a theme colours the buttons', async ({ page }) => {
	await themed(page);
	await page.goto(MEMBERS);
	const submit = page.locator('[data-view="login-required"] button[type="submit"]').first();
	await expect(submit).toBeVisible();
	expect(await submit.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(COLOURS.primary);
	expect(await submit.evaluate((b) => getComputedStyle(b).color)).toBe(COLOURS['primary-foreground']);
	expect(await submit.evaluate((b) => getComputedStyle(b).fontFamily)).toBe(FONTS['font-ui']);
	const field = page.locator('[data-view="login-required"] input[type="email"]').first();
	expect(await field.evaluate((i) => getComputedStyle(i).borderTopColor)).toBe(COLOURS.rule);
	// an outline button (the colour scheme's, in the bar from lg up) on a hairline in the rule colour
	await page.setViewportSize({ width: 1280, height: 900 });
	const toggle = page.locator('header [data-nav-slot] ~ div button').first();
	await expect(toggle).toBeVisible();
	expect(await toggle.evaluate((b) => getComputedStyle(b).borderTopColor)).toBe(COLOURS.rule);
	expect(await toggle.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe(COLOURS.ground);
});

test('a theme sets the face of each kind of text: headings, text, code, menus and buttons', async ({ page }) => {
	await themed(page);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto(POST);
	await expect(page.locator('[data-view="entry"] .prose p').first()).toBeVisible();
	expect(await style(page, 'main h1', 'font-family')).toBe(FONTS['font-display']);
	expect(await style(page, '.prose h2', 'font-family')).toBe(FONTS['font-display']);
	expect(await style(page, '.prose p', 'font-family')).toBe(FONTS['font-body']);
	expect(await style(page, '.prose code', 'font-family')).toBe(FONTS['font-code']);
	expect(await style(page, 'header nav a', 'font-family')).toBe(FONTS['font-ui']);
	expect(await style(page, 'header button', 'font-family')).toBe(FONTS['font-ui']);
	expect(await style(page, 'footer nav a', 'font-family')).toBe(FONTS['font-ui']);
});
