// A published site without a live CMS: the Crumb & Co fixture published by scripts/publish.mjs
// (e2e/published-fixture.mjs), served the way GitHub Pages serves a branch (e2e/pages-server.mjs), with
// every request to the CMS answered by Playwright from the same fixture (e2e/fixture-cms.mjs), so the
// failure cases can be made at will. Runs in CI (npm run test:published:fixture,
// playwright.fixture.config.ts); the checks against the live CMS are e2e/published.spec.ts.
// What it holds: a reader with JavaScript never sees a snapshot while the app can show the page (a deep
// link to an entry, a listing and the home page, and a second published page loaded as a document of its
// own); a first read that fails or finds nothing shows the app's current message in the snapshot's
// place; a CMS that does not answer shows the snapshot after 3 s, whose links then load their own
// published pages, and the app's render takes its place once it has settled after all; a page that never
// settles shows the app's render as it is; a chunk of the waiting state that does not load shows the
// snapshot at once.
import { expect, test, type Page, type Route } from '@playwright/test';
// @ts-expect-error: a plain module without types
import { answer, FIXTURE_CMS } from './fixture-cms.mjs';

const ENTRY = 'en/journal/sourdough-course/mix-the-dough';
const MARK = 'STALE SNAPSHOT TEXT';

type Frame = { at: number; stale: boolean; content: boolean; skeleton: boolean; blank: boolean };
declare global {
	interface Window {
		__frames: Frame[];
	}
}

/** Records, on every frame from the first, what a reader sees. */
async function watchFrames(page: Page): Promise<void> {
	await page.addInitScript((mark) => {
		window.__frames = [];
		const seen = (el: Element) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height > 0;
		const tick = () => {
			const body = document.body;
			if (body) {
				const text = body.innerText;
				const view = document.querySelector('main [data-view], main [role=alert]');
				const skeleton = [...document.querySelectorAll('[data-skeleton]')].some(seen);
				window.__frames.push({ at: performance.now(), stale: text.includes(mark), content: !!view && seen(view), skeleton, blank: !text.trim() });
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}, MARK);
}
const frames = (page: Page) => page.evaluate(() => window.__frames);

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };

type Cms = (url: URL, body: Record<string, unknown>, route: Route) => Promise<boolean> | boolean;

/** Answers the app's CMS requests from the fixture; `special` may answer one first (true: answered). */
async function fixtureCms(page: Page, special: Cms = () => false): Promise<void> {
	await page.route(`${FIXTURE_CMS}/**`, async (route) => {
		const request = route.request();
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
		const url = new URL(request.url());
		const body = (() => {
			try {
				return (request.postDataJSON() ?? {}) as Record<string, unknown>;
			} catch {
				return {};
			}
		})();
		if (await special(url, body, route)) return;
		const a = answer(request.url(), { method: request.method(), body: request.postData() ?? undefined }) as { status: number; type: string; body: string | Buffer } | null;
		if (!a) return route.abort();
		await route.fulfill({ status: a.status, contentType: a.type, body: a.body, headers: CORS });
	});
}

/** Marks the published page of `path` as out of date: its snapshot holds MARK, which the CMS never answers. */
async function staleSnapshot(page: Page, path: string, transform = (html: string) => html): Promise<void> {
	await page.route(new RegExp(`/${path.replace(/[/.]/g, '\\$&')}$`), async (route) => {
		if (route.request().resourceType() !== 'document') return route.fallback();
		const response = await route.fetch();
		const html = await response.text();
		expect(html, 'a snapshot page').toContain('data-cms-snapshot');
		await route.fulfill({ response, body: transform(html.replace(/(<main[^>]*>)/, `$1<p>${MARK}</p>`)) });
	});
}

const isResolve = (url: URL, body: Record<string, unknown>, path: string) => url.pathname.endsWith('/rpc/cms_resolve') && body.p_path === path;
const hang = () => new Promise<never>(() => undefined);

/** Nothing stale ever, and once the page is there it stays. */
function expectFresh(all: Frame[]): void {
	expect(all.length).toBeGreaterThan(10);
	expect(all.filter((f) => f.stale)).toEqual([]);
	const first = all.findIndex((f) => f.content);
	expect(first).toBeGreaterThan(-1);
	expect(all.slice(first).filter((f) => !f.content || f.skeleton || f.blank)).toEqual([]);
}

test.describe('a published page with JavaScript', () => {
	for (const [name, path, view] of [
		['an entry', ENTRY, 'entry'],
		['a listing', 'en/journal', 'listing'],
		['the home page', 'en', 'entry'],
	] as const) {
		test(`never shows ${name} as published`, async ({ page }) => {
			await fixtureCms(page);
			await watchFrames(page);
			await staleSnapshot(page, path);
			await page.goto(path);
			await expect(page.locator(`main [data-view="${view}"]`).first()).toBeVisible();
			await page.waitForTimeout(1000);
			expectFresh(await frames(page));
			// the app's render is the page now; the snapshot is gone
			expect(await page.locator('#root').count()).toBe(1);
			expect(await page.locator('#cms-app').count()).toBe(0);
		});
	}

	test('never shows a second published page as published, loaded as a document of its own', async ({ page }) => {
		await fixtureCms(page);
		await watchFrames(page);
		await page.goto('en');
		await expect(page.locator('main [data-view="entry"]').first()).toBeVisible();
		// the second page changes after the first was loaded; a full load fetches its published document
		await staleSnapshot(page, 'en/journal');
		const document = page.waitForRequest((r) => r.resourceType() === 'document' && r.url().endsWith('/en/journal'));
		await page.goto('en/journal');
		await document;
		await expect(page.locator('main [data-view="listing"]').first()).toBeVisible();
		await page.waitForTimeout(1000);
		expectFresh(await frames(page));
	});

	test("shows the app's message when the first read fails, never the snapshot", async ({ page }) => {
		await fixtureCms(page, async (url, body, route) => {
			if (!isResolve(url, body, `/${ENTRY}`)) return false;
			await route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}', headers: CORS });
			return true;
		});
		await watchFrames(page);
		await staleSnapshot(page, ENTRY);
		await page.goto(ENTRY);
		await expect(page.locator('#root main [role=alert]')).toBeVisible();
		await page.waitForTimeout(500);
		expectFresh(await frames(page));
		expect(await page.locator('#cms-app').count()).toBe(0);
	});

	test('shows not found when the CMS no longer has the page, never the snapshot', async ({ page }) => {
		await fixtureCms(page, async (url, body, route) => {
			if (!isResolve(url, body, `/${ENTRY}`)) return false;
			await route.fulfill({ status: 200, contentType: 'application/json', body: '{"kind":"not-found"}', headers: CORS });
			return true;
		});
		await watchFrames(page);
		await staleSnapshot(page, ENTRY);
		await page.goto(ENTRY);
		await expect(page.locator('#root main h1')).toHaveText('Page not found');
		await page.waitForTimeout(500);
		expectFresh(await frames(page));
	});

	test('a CMS that does not answer shows the snapshot after 3 s; its links load their own published pages', async ({ page }) => {
		const warnings: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'warning') warnings.push(m.text());
		});
		await fixtureCms(page, (url) => (url.pathname.endsWith('/rpc/cms_resolve') ? hang() : false));
		await watchFrames(page);
		await page.goto(ENTRY, { waitUntil: 'commit' });
		await expect(page.locator('#root main [data-view="entry"] h1').first()).toBeVisible({ timeout: 10_000 });
		const all = await frames(page);
		expect(all.filter((f) => f.at < 2500 && !f.blank)).toEqual([]);
		expect(warnings.some((w) => w.includes('within 3 s') && w.includes('showing the page as published'))).toBe(true);
		// a click in the shown snapshot is the browser's: the next published page loads as a document,
		// and the screen shows it (no hidden app takes the click)
		const document = page.waitForRequest((r) => r.resourceType() === 'document' && r.url().endsWith('/en/journal'));
		await page.locator('#root header a[href$="/en/journal"]').first().click();
		await document;
		await expect(page).toHaveURL(/\/en\/journal$/);
		await expect(page.locator('#root main [data-view="listing"]').first()).toBeVisible({ timeout: 10_000 });
	});

	test("the app's render takes the shown snapshot's place once it has settled after all", async ({ page }) => {
		let release: () => void = () => undefined;
		const late = new Promise<void>((resolve) => (release = resolve));
		await fixtureCms(page, async (url, body) => {
			if (isResolve(url, body, `/${ENTRY}`)) await late;
			return false;
		});
		await staleSnapshot(page, ENTRY);
		await page.goto(ENTRY, { waitUntil: 'commit' });
		await expect(page.getByText(MARK)).toBeVisible({ timeout: 10_000 });
		release();
		await expect(page.getByText(MARK)).toHaveCount(0, { timeout: 10_000 });
		await expect(page.locator('#root main [data-view="entry"] h1')).toBeVisible();
		expect(await page.locator('#root').count()).toBe(1);
	});

	test('a page that never settles shows the app\'s render as it is after the give-up', async ({ page }) => {
		test.setTimeout(60_000);
		const warnings: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'warning') warnings.push(m.text());
		});
		// without the page's list of copies its image is signed, and signing never answers
		await fixtureCms(page, (url) => (url.pathname.includes('/storage/v1/object/sign/') ? hang() : false));
		await staleSnapshot(page, ENTRY, (html) => html.replace(/<script type="application\/json" id="cms-media">[\s\S]*?<\/script>/, ''));
		await page.goto(ENTRY, { waitUntil: 'commit' });
		// meanwhile the snapshot, from 3 s on
		await expect(page.getByText(MARK)).toBeVisible({ timeout: 10_000 });
		await expect(page.getByText(MARK)).toHaveCount(0, { timeout: 20_000 });
		await expect(page.locator('#root main [data-view="entry"] h1')).toBeVisible();
		expect(warnings.some((w) => w.includes('did not settle within 10 s: showing it as it is'))).toBe(true);
	});

	test('a chunk of the waiting state that does not load shows the snapshot at once', async ({ page }) => {
		const warnings: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'warning') warnings.push(m.text());
		});
		await fixtureCms(page);
		await page.route(/\/assets\/reveal-[\w-]+\.js$/, (route) => route.abort());
		await watchFrames(page);
		await page.goto(ENTRY, { waitUntil: 'commit' });
		await expect(page.locator('#root main [data-view="entry"] h1').first()).toBeVisible({ timeout: 10_000 });
		await expect.poll(() => warnings.some((w) => w.includes('the app could not start'))).toBe(true);
		// well before the 3 s of the inline script
		const shown = (await frames(page)).find((f) => !f.blank);
		expect(shown?.at).toBeLessThan(2500);
	});
});

test.describe('a published page without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('has its text in the HTML, and an unknown address answers 404 with noindex', async ({ page, request }) => {
		await page.goto(ENTRY);
		await expect(page.locator('main h1').first()).toHaveText('Mix the dough');
		const missing = await request.get('en/no-such-page');
		expect(missing.status()).toBe(404);
		expect(await missing.text()).toContain('<meta name="robots" content="noindex" />');
	});
});
