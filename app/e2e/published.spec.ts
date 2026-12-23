// A published site (scripts/publish.mjs) served the way GitHub Pages serves a branch (e2e/pages-server.mjs),
// against the live CMS: a reader with JavaScript never sees a snapshot, also when every page changed
// since the publish (editors watch their edits on the site), nothing shifts or flashes when the current
// page takes the snapshot's place, a reader without JavaScript gets the page, and a CMS that does not
// answer shows the snapshot after 3 s. Run with npm run test:published (playwright.published.config.ts).
// The failure cases (a failed or empty first read, the give-up, a chunk that does not load) run without a
// live CMS, in CI: e2e/published-fixture.spec.ts.
// `today`: the same build as an app shell without snapshots (as deployed before), to compare the time to
// content with.
import { expect, test, type Page, type Route } from '@playwright/test';

const PAGE = 'en/recipes/focaccia';
const MARK = 'STALE SNAPSHOT TEXT';
const today = process.env.PUBLISHED_TODAY_BASE;

declare global {
	interface Window {
		__frames: { at: number; stale: boolean; content: boolean; skeleton: boolean; blank: boolean }[];
	}
}

/** Records, on every frame from the first, what a reader sees: the stale mark, the page's content, a skeleton, or nothing. */
async function watchFrames(page: Page): Promise<void> {
	await page.addInitScript((mark) => {
		window.__frames = [];
		const seen = (el: Element) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height > 0;
		const tick = () => {
			const body = document.body;
			if (body) {
				const text = body.innerText;
				const view = document.querySelector('main [data-view]');
				const skeleton = [...document.querySelectorAll('[data-skeleton]')].some(seen);
				window.__frames.push({ at: performance.now(), stale: text.includes(mark), content: !!view && seen(view), skeleton, blank: !text.trim() });
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}, MARK);
}

/** Serves the snapshot of `path` with its title changed, so that it no longer matches the CMS; `transform` changes the page further. */
async function staleSnapshot(page: Page, path: string, transform = (html: string) => html): Promise<void> {
	await page.route(`**/${path}`, async (route: Route) => {
		if (route.request().resourceType() !== 'document') return route.fallback();
		const response = await route.fetch();
		const html = await response.text();
		const root = html.indexOf('<div id="root">');
		expect(root, 'a snapshot page').toBeGreaterThan(0);
		// every text of the snapshot's main area is out of date
		const changed = html.slice(0, root) + html.slice(root).replace(/(<main[^>]*>)/, `$1<p>${MARK}</p>`).replace(/>Focaccia</g, `>${MARK}<`);
		await route.fulfill({ response, body: transform(changed) });
	});
}

const frames = (page: Page) => page.evaluate(() => window.__frames);

test.describe('with JavaScript', () => {
	test('a changed page is never shown as published, on a deep link', async ({ page }) => {
		await watchFrames(page);
		await staleSnapshot(page, PAGE);
		await page.goto(PAGE);
		await expect(page.locator('main [data-view="entry"] h1').first()).toBeVisible();
		await page.waitForTimeout(1500);
		const all = await frames(page);
		expect(all.length).toBeGreaterThan(10);
		expect(all.filter((f) => f.stale)).toEqual([]);
		// once the page is there, it stays: no skeleton, no blank frame after it
		const first = all.findIndex((f) => f.content);
		expect(first).toBeGreaterThan(-1);
		expect(all.slice(first).filter((f) => !f.content || f.skeleton || f.blank)).toEqual([]);
	});

	test('a changed page is never shown as published, on a client navigation', async ({ page }) => {
		await watchFrames(page);
		await staleSnapshot(page, PAGE);
		await page.goto('en/recipes');
		await expect(page.locator('main [data-view="listing"]').first()).toBeVisible();
		await page.locator(`main a[href$="${PAGE}"]`).first().click();
		await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
		await expect(page.locator('main [data-view="entry"] h1').first()).toBeVisible();
		await page.waitForTimeout(1000);
		expect((await frames(page)).filter((f) => f.stale)).toEqual([]);
	});

	test('a changed second page is never shown as published, loaded as a document of its own', async ({ page }) => {
		await watchFrames(page);
		await page.goto('en/recipes');
		await expect(page.locator('main [data-view="listing"]').first()).toBeVisible();
		await staleSnapshot(page, PAGE);
		const document = page.waitForRequest((r) => r.resourceType() === 'document' && r.url().endsWith(PAGE));
		await page.goto(PAGE);
		await document;
		await expect(page.locator('main [data-view="entry"] h1').first()).toBeVisible();
		await page.waitForTimeout(1000);
		expect((await frames(page)).filter((f) => f.stale)).toEqual([]);
	});

	test('control: without the waiting state the changed snapshot is seen', async ({ page }) => {
		await watchFrames(page);
		await staleSnapshot(page, PAGE, (html) => html.replace(/<script>!function\(w,h\)\{h\.setAttribute\("data-cms-wait"[\s\S]*?<\/script>/, ''));
		await page.goto(PAGE);
		await expect(page.locator('main [data-view="entry"] h1').first()).toBeVisible();
		await page.waitForTimeout(500);
		expect((await frames(page)).some((f) => f.stale)).toBe(true);
	});

	test("the page's images are the snapshot's copies, never signed", async ({ page }) => {
		const signed: string[] = [];
		page.on('request', (r) => {
			if (r.method() === 'POST' && r.url().includes('/storage/v1/object/sign/')) signed.push(r.postData() ?? '');
		});
		await page.goto(PAGE);
		const cover = page.locator('main img[fetchpriority="high"]');
		await expect(cover).toHaveAttribute('src', /^media\/[0-9a-f]{20}\.jpg$/);
		await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
		const copied = Object.keys(JSON.parse((await page.locator('#cms-media').textContent()) ?? '{}') as object);
		expect(copied.length).toBeGreaterThan(0);
		await page.waitForLoadState('networkidle');
		// the warm-up signs other pages' images later; none of this page's
		expect(signed.filter((body) => copied.some((key) => body.includes(key)))).toEqual([]);
	});

	test('nothing shifts when the current page takes the snapshot\'s place', async ({ page }) => {
		await page.addInitScript(() => {
			(window as unknown as { __cls: number }).__cls = 0;
			new PerformanceObserver((list) => {
				for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
			}).observe({ type: 'layout-shift', buffered: true });
		});
		for (const path of [PAGE, 'en', 'en/journal', 'en/baking-guide', 'de/journal/unser-neuer-holzofen']) {
			await page.goto(path);
			await expect(page.locator('main [data-view]').first()).toBeVisible();
			await page.waitForLoadState('networkidle');
			await page.waitForTimeout(800);
			expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), path).toBeLessThan(0.001);
		}
	});

	test('live updates join as on any page', async ({ page }) => {
		const sockets: string[] = [];
		page.on('websocket', (ws) => sockets.push(ws.url()));
		await page.goto(PAGE);
		await expect(page.locator('main [data-view="entry"]').first()).toBeVisible();
		await expect.poll(() => sockets.some((u) => u.includes('/realtime/v1/')), { timeout: 20_000 }).toBe(true);
	});

	test('a CMS that does not answer shows the snapshot after 3 s, with a warning', async ({ page }) => {
		const warnings: string[] = [];
		page.on('console', (m) => {
			if (m.type() === 'warning') warnings.push(m.text());
		});
		await page.route('**/rest/v1/**', (route) => new Promise(() => void route));
		await watchFrames(page);
		const start = Date.now();
		await page.goto(PAGE, { waitUntil: 'commit' });
		await expect(page.locator('#root main h1').first()).toBeVisible({ timeout: 10_000 });
		const after = Date.now() - start;
		expect(after).toBeGreaterThan(2500);
		expect(warnings.some((w) => w.includes('within 3 s') && w.includes('showing the page as published'))).toBe(true);
		// before that, nothing but the background
		const all = await frames(page);
		expect(all.filter((f) => f.at < 2500 && !f.blank)).toEqual([]);
	});
});

test.describe('time to content', () => {
	test.skip(!today, 'PUBLISHED_TODAY_BASE names the app shell without snapshots');
	// `content`: the first frame that shows the page's view; `complete`: the last change to the page's DOM
	// (the app shell shows the page's own answer first and fills in its other reads, authors, cards,
	// afterwards; a published page shows it once, complete)
	for (const network of ['unthrottled', 'Fast 3G'] as const) {
		test(`a published page is complete no later than the app without snapshots (${network})`, async ({ browser }, info) => {
			test.setTimeout(600_000);
			const measure = async (url: string) => {
				const context = await browser.newContext();
				const page = await context.newPage();
				if (network === 'Fast 3G') {
					const cdp = await context.newCDPSession(page);
					await cdp.send('Network.enable');
					await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: ((1.6 * 1024 * 1024) / 8) * 0.9, uploadThroughput: ((750 * 1024) / 8) * 0.9 });
				}
				await watchFrames(page);
				await page.addInitScript(() => {
					const w = window as unknown as { __changed: number };
					w.__changed = 0;
					new MutationObserver(() => (w.__changed = performance.now())).observe(document, { subtree: true, childList: true, characterData: true });
				});
				await page.goto(url);
				await expect(page.locator('main [data-view="entry"] h1').first()).toBeVisible({ timeout: 60_000 });
				await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => undefined);
				await page.waitForTimeout(network === 'Fast 3G' ? 4000 : 1500);
				const content = (await frames(page)).find((f) => f.content)?.at ?? Number.NaN;
				const complete = await page.evaluate(() => (window as unknown as { __changed: number }).__changed);
				await context.close();
				return { content, complete };
			};
			const base = info.project.use.baseURL ?? '';
			const runs = network === 'Fast 3G' ? 3 : 5;
			const published: { content: number; complete: number }[] = [];
			const shell: { content: number; complete: number }[] = [];
			for (let i = 0; i < runs; i++) {
				published.push(await measure(new URL(PAGE, base).href));
				shell.push(await measure(new URL(PAGE, new URL(today as string, base)).href));
			}
			const median = (list: number[]) => Math.round([...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] as number);
			const of = (list: typeof published, key: 'content' | 'complete') => median(list.map((m) => m[key]));
			const line = `${network}: published content ${of(published, 'content')} ms, complete ${of(published, 'complete')} ms; app shell content ${of(shell, 'content')} ms, complete ${of(shell, 'complete')} ms (medians of ${runs})`;
			process.stdout.write(`time to content ${line}\n`);
			info.annotations.push({ type: 'timing', description: line });
			expect(of(published, 'complete')).toBeLessThan(of(shell, 'complete') * 1.15 + 200);
		});
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a page has its text, canonical address and alternates in the HTML', async ({ page }) => {
		await page.goto('de/journal/unser-neuer-holzofen');
		await expect(page.locator('main h1').first()).toBeVisible();
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/de\/journal\/unser-neuer-holzofen$/);
		expect(await page.locator('link[rel="alternate"][hreflang]').count()).toBeGreaterThan(1);
		expect(await page.locator('main').innerText()).toMatch(/\w{4,}/);
		await page.goto(PAGE);
		// the snapshot's images are its copies, loaded lazily
		const cover = page.locator('main img[src^="media/"]').first();
		await expect(cover).toHaveAttribute('loading', 'lazy');
		await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
	});

	test('every address of the sitemap answers 200, an unknown one 404 with noindex', async ({ request, baseURL }) => {
		const sitemap = await request.get('sitemap.xml');
		expect(sitemap.status()).toBe(200);
		const urls = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] as string);
		expect(urls.length).toBeGreaterThan(5);
		for (const url of urls) {
			expect(url.startsWith(baseURL ?? ''), url).toBe(true);
			expect((await request.get(url)).status(), url).toBe(200);
		}
		const missing = await request.get('en/no-such-page');
		expect(missing.status()).toBe(404);
		expect(await missing.text()).toContain('<meta name="robots" content="noindex" />');
		expect((await request.get('robots.txt')).status()).toBe(200);
	});
});
