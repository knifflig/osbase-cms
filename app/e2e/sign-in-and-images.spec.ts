// Round 4b in the built app (Crumb & Co, the mockups vault):
// - the sign-in button sits where the menus' Sign in item is (cms_menus.kind 'sign-in', API 2.5): in the
//   header bar from lg up, in the menu sheet below, in the footer where that item is shown; the header
//   has no button of its own; a CMS before 2.5 keeps the header's own button at its end;
// - a category, an author and a post's authors without an image draw no placeholder, and the title does
//   not move vertically between a page with a cover and one without.
// The CMS under test may still speak 2.4, so the 2.5 rows and the missing images are added to the real
// answers on their way to the page (as html-and-shell.spec.ts does). E2E_SHOTS=<dir> saves screenshots.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const CLS_MAX = 0.05;
const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 390, height: 844 };

type Json = Record<string, unknown>;
type Row = Json & { lang: string; menu: string; position: number; parent: number | null; kind?: string | null };

test.afterEach(async ({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

/**
 * The shell of API 2.5: every row gets kind null; a Sign in row is put at `at` (1-based among a menu's
 * rows, Infinity: last) of each listed menu, in every language.
 */
async function signInAt(page: Page, places: Partial<Record<'header' | 'footer', number>>) {
	await page.route('**/rest/v1/rpc/cms_shell', async (route) => {
		const response = await route.fetch();
		const shell = JSON.parse(await response.text()) as Json & { menus: Row[] };
		const menus: Row[] = shell.menus.filter((r) => r.kind !== 'sign-in').map((r) => ({ ...r, kind: null }));
		for (const [menu, at] of Object.entries(places)) {
			for (const lang of new Set(menus.map((r) => r.lang))) {
				const rows = menus.filter((r) => r.menu === menu && r.lang === lang);
				const position = Math.min(at, rows.length + 1);
				for (const r of rows) {
					if (r.position >= position) r.position += 1;
					if (r.parent !== null && r.parent >= position) r.parent += 1;
				}
				// the row as the CMS gives it (supabase/fixtures/cms-menus-sign-in.json)
				menus.push({ lang, menu, position, depth: 0, parent: null, label: 'Sign in', path: null, url: null, target_lang: null, kind: 'sign-in' });
			}
		}
		await route.fulfill({ response, json: { ...shell, menus, api_version: '2.5' } });
	});
}

/** A CMS before 2.5: no kind, no Sign in rows. */
async function olderShell(page: Page) {
	await page.route('**/rest/v1/rpc/cms_shell', async (route) => {
		const response = await route.fetch();
		const shell = JSON.parse(await response.text()) as Json & { menus: Row[] };
		const menus = shell.menus.filter((r) => r.kind !== 'sign-in').map((r) => {
			const { kind, ...rest } = r;
			void kind;
			return rest;
		});
		await route.fulfill({ response, json: { ...shell, menus, api_version: '2.4' } });
	});
}

/** The answers of these addresses without their cover. */
async function withoutCover(page: Page, paths: string[]) {
	await page.route('**/rest/v1/rpc/cms_resolve', async (route) => {
		const request = route.request();
		if (request.method() !== 'POST' || !paths.includes(String((request.postDataJSON() as { p_path?: string }).p_path))) return route.fallback();
		const response = await route.fetch();
		const answer = JSON.parse(await response.text()) as Json & { entry?: Json };
		if (answer.entry) answer.entry.cover = null;
		await route.fulfill({ response, json: answer });
	});
}

/** Every author without a picture, wherever the app reads the authors' entries. */
async function authorsWithoutPictures(page: Page) {
	await page.route('**/rest/v1/cms_entries?**', async (route) => {
		const response = await route.fetch();
		const rows = JSON.parse(await response.text()) as Json[];
		await route.fulfill({ response, json: Array.isArray(rows) ? rows.map((r) => (String(r.path).includes('/authors/') ? { ...r, cover: null } : r)) : rows });
	});
}

type Shift = { value: number; sources: string[] };
declare global {
	interface Window {
		__allShifts: Shift[];
	}
}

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

async function navigate(page: Page, path: string): Promise<void> {
	await page.evaluate((to) => {
		const a = Object.assign(document.createElement('a'), { href: to });
		document.body.append(a);
		a.click();
		a.remove();
	}, path);
}

async function titleTop(page: Page, title: string): Promise<number> {
	await expect(page.locator('h1')).toContainText(title);
	await page.waitForLoadState('networkidle').catch(() => undefined);
	await page.waitForTimeout(600);
	return page.locator('h1').evaluate((h) => Math.round(h.getBoundingClientRect().top + window.scrollY));
}

const shiftsSince = async (page: Page, from: number) => {
	const list = (await page.evaluate(() => window.__allShifts)).slice(from);
	return { cls: list.reduce((s, x) => s + x.value, 0), text: JSON.stringify(list) };
};

const shots = process.env.E2E_SHOTS;
async function shoot(page: Page, name: string, locator?: ReturnType<Page['locator']>) {
	if (!shots) return;
	mkdirSync(shots, { recursive: true });
	const path = join(shots, `${name}-${page.viewportSize()?.width ?? 0}.png`);
	await page.waitForFunction(() => [...document.images].every((i) => i.complete), undefined, { timeout: 10_000 }).catch(() => undefined);
	if (locator) await locator.screenshot({ path, animations: 'allow' });
	else await page.screenshot({ path, animations: 'allow' });
}

test.describe('Sign in in the menus', () => {
	test('desktop: the button at the header item\'s place (last), and in the footer where its item is shown; no button of its own', async ({ page }) => {
		await page.setViewportSize(DESKTOP);
		await signInAt(page, { header: Infinity, footer: 2 });
		await page.goto('en/about');
		const items = page.locator('header [data-nav-slot] nav > ul > li');
		await expect(items.last().locator('button[data-auth]')).toHaveText('Sign in');
		await expect(items.last()).toHaveAttribute('data-sign-in', '');
		// once: no other sign-in button in the header
		await expect(page.locator('header button[data-auth]')).toHaveCount(1);
		const footer = page.locator('footer nav li');
		await expect(footer.nth(1).locator('button[data-auth]')).toHaveText('Sign in');
		await expect(footer.nth(0)).not.toHaveAttribute('data-sign-in', '');
		await shoot(page, 'sign-in-header', page.locator('header'));
		await shoot(page, 'sign-in-footer', page.locator('footer'));
		// it says it opens a dialog, and opens the account dialog; closed, focus is back on it
		await expect(page.locator('button[data-auth]').first()).toHaveAttribute('aria-haspopup', 'dialog');
		await items.last().locator('button').click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(items.last().locator('button')).toBeFocused();
	});

	test('desktop: the arrow keys reach the sign-in button like the links beside it', async ({ page }) => {
		await page.setViewportSize(DESKTOP);
		await signInAt(page, { header: Infinity });
		await page.goto('en/about');
		const items = page.locator('header [data-nav-slot] nav > ul > li');
		const button = items.last().locator('button[data-auth]');
		await expect(button).toHaveText('Sign in');
		const before = items.nth((await items.count()) - 2).locator('a, button').first();
		await before.focus();
		await page.keyboard.press('ArrowRight');
		await expect(button).toBeFocused();
	});

	test('desktop: moved to the front of the header; hidden in the footer gives no button there', async ({ page }) => {
		await page.setViewportSize(DESKTOP);
		await signInAt(page, { header: 1 });
		await page.goto('en/about');
		await expect(page.locator('header [data-nav-slot] nav > ul > li').first().locator('button[data-auth]')).toHaveText('Sign in');
		await expect(page.locator('footer nav')).toBeVisible();
		await expect(page.locator('footer button[data-auth]')).toHaveCount(0);
		await shoot(page, 'sign-in-footer-hidden', page.locator('footer'));
	});

	test('mobile: no button in the bar; the sheet lists it at its place, and it opens the dialog', async ({ page }) => {
		await page.setViewportSize(MOBILE);
		await signInAt(page, { header: Infinity });
		await page.goto('en/about');
		await expect(page.locator('h1')).toBeVisible();
		await expect(page.locator('header button[data-auth]:visible')).toHaveCount(0);
		await page.locator('header [data-menu-trigger]').click();
		const sheet = page.getByRole('dialog');
		const tree = sheet.getByRole('navigation', { name: 'Main' }).locator(':scope > ul > li');
		await expect(tree.last().locator('button[data-auth]')).toHaveText('Sign in');
		await shoot(page, 'sign-in-sheet');
		await tree.last().locator('button').click();
		await expect(page.getByRole('dialog')).toHaveCount(1);
		await expect(page.getByRole('dialog')).toContainText(/sign in/i);
		await expect(page.locator('[data-auth-form="password"] input[type="email"]')).toBeVisible();
		await shoot(page, 'sign-in-dialog');
		// the sheet closed and took the button along: focus returns to the menu button
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.locator('header [data-menu-trigger]')).toBeFocused();
	});

	for (const viewport of [DESKTOP, MOBILE])
		test(`the defaults (header shown last, footer hidden) at ${viewport.width}: header and footer`, async ({ page }) => {
			await page.setViewportSize(viewport);
			await signInAt(page, { header: Infinity });
			await page.goto('en/about');
			await expect(page.locator('h1')).toBeVisible();
			await expect(page.locator('footer button[data-auth]')).toHaveCount(0);
			// from lg up in the bar, below it in the sheet only
			await expect(page.locator('header button[data-auth]:visible')).toHaveCount(viewport === DESKTOP ? 1 : 0);
			await shoot(page, 'defaults-header', page.locator('header'));
			await shoot(page, 'defaults-footer', page.locator('footer'));
		});

	for (const viewport of [DESKTOP, MOBILE])
		test(`an older CMS (2.4): the header's own button at its end, ${viewport.width}`, async ({ page }) => {
			await page.setViewportSize(viewport);
			await olderShell(page);
			await page.goto('en/about');
			const own = page.locator('header button[data-auth]');
			await expect(own).toHaveCount(1);
			await expect(own).toBeVisible();
			await expect(page.locator('header [data-sign-in]')).toHaveCount(0);
			await expect(page.locator('footer button[data-auth]')).toHaveCount(0);
		});
});

test('the title text\'s slide (.cover-text): translate and opacity, and none with prefers-reduced-motion', async ({ page }) => {
	await page.setViewportSize(DESKTOP);
	const transition = () => page.locator('article header .cover-text').first().evaluate((e) => {
		const style = getComputedStyle(e);
		return { property: style.transitionProperty, duration: style.transitionDuration };
	});
	await page.goto('en/categories/bread');
	await expect(page.locator('h1')).toContainText('Bread');
	const moving = await transition();
	expect(moving.property.split(', ').sort()).toEqual(['opacity', 'translate']);
	expect(moving.duration.split(', ').every((d) => parseFloat(d) > 0), moving.duration).toBe(true);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect((await transition()).property).toBe('none');
});

for (const [size, viewport] of [
	['mobile', MOBILE],
	['desktop', DESKTOP],
] as const) {
	test.describe(`no empty image placeholders, ${size}`, () => {
		test('a category without a cover: no slot, the title where a category with one has it', async ({ page }) => {
			await page.setViewportSize(viewport);
			await observeShifts(page);
			await withoutCover(page, ['/en/categories/pastry']);
			await page.goto('en/categories/bread');
			const withCover = await titleTop(page, 'Bread');
			await expect(page.locator('.cover-slot img')).toBeVisible();
			const before = (await page.evaluate(() => window.__allShifts)).length;
			await navigate(page, 'en/categories/pastry');
			expect(await titleTop(page, 'Pastry')).toBe(withCover);
			await expect(page.locator('article header .cover-slot')).toHaveCount(0);
			await expect(page.locator('article header .bg-raised')).toHaveCount(0);
			await shoot(page, 'category-without-cover');
			await navigate(page, 'en/categories/bread');
			expect(await titleTop(page, 'Bread')).toBe(withCover);
			const { cls, text } = await shiftsSince(page, before);
			expect(cls, text).toBeLessThan(CLS_MAX);
		});

		test('an author without a picture: no round placeholder on their page, beside a post or in its author box', async ({ page }) => {
			await page.setViewportSize(viewport);
			await observeShifts(page);
			await withoutCover(page, ['/en/authors/tom-weber']);
			await authorsWithoutPictures(page);
			await page.goto('en/authors/mia-baker');
			const withPicture = await titleTop(page, 'Mia Baker');
			const before = (await page.evaluate(() => window.__allShifts)).length;
			await navigate(page, 'en/authors/tom-weber');
			expect(await titleTop(page, 'Tom Weber')).toBe(withPicture);
			await expect(page.locator('article header .cover-slot')).toHaveCount(0);
			await expect(page.locator('article header .rounded-full')).toHaveCount(0);
			await shoot(page, 'author-without-picture');
			const { cls, text } = await shiftsSince(page, before);
			expect(cls, text).toBeLessThan(CLS_MAX);
			// a post by both: the names only, in the meta and in the author boxes
			await navigate(page, 'en/journal/our-new-wood-fired-oven');
			await expect(page.locator('h1')).toContainText('Our new wood-fired oven');
			const people = page.locator('[data-person]');
			await expect(people.first()).toBeVisible();
			await page.waitForLoadState('networkidle').catch(() => undefined);
			expect(await people.count()).toBeGreaterThan(0);
			await expect(page.locator('[data-person="picture"]')).toHaveCount(0);
			await expect(page.locator('[data-person] .rounded-full')).toHaveCount(0);
			await shoot(page, 'post-authors-without-pictures');
		});

		test('a post without a cover: no slot, the title stays put, and authors with pictures show them', async ({ page }) => {
			await page.setViewportSize(viewport);
			await page.goto('en/journal/our-new-wood-fired-oven');
			const withCover = await titleTop(page, 'Our new wood-fired oven');
			await expect(page.locator('[data-person="picture"] .rounded-full').first()).toBeVisible();
			await navigate(page, 'en/journal/feed-your-starter');
			expect(await titleTop(page, 'Feed your starter')).toBe(withCover);
			await expect(page.locator('article header .cover-slot')).toHaveCount(0);
			await expect(page.locator('article header [data-cover-block] .bg-raised')).toHaveCount(0);
		});
	});
}
