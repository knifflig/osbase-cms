// Layout shift of the built site on a cold first visit (no cache: each test has a fresh browser context),
// on a throttled network (Fast 3G through the DevTools protocol) at a phone's and a desktop's width. The
// Cumulative Layout Shift is the sum of every shift without recent input (stricter than the windowed
// score of Core Web Vitals); each page must stay under CLS_MAX. On failure the message lists what
// shifted. E2E_CLS_REPORT=1 prints every page's score and shifts (to compare before and after a change).
import { expect, test, type Page } from '@playwright/test';

const CLS_MAX = 0.05;

// one page of each type the Crumb & Co site has
const PAGES = [
	['home', 'en'],
	['listing (posts)', 'en/recipes'],
	['listing (collection)', 'en/authors'],
	['post with cover and authors', 'en/journal/our-new-wood-fired-oven'],
	['recipe', 'en/recipes/focaccia'],
	['page with sub-pages', 'en/baking-guide'],
	['page of a multipage post', 'en/journal/sourdough-course/stretch-and-fold'],
	['German post', 'de/journal/unser-neuer-holzofen'],
	['collection entry (author)', 'en/authors/mia-baker'],
	['collection entry (category)', 'en/categories/bread'],
] as const;

const SIZES = [
	['mobile', { width: 390, height: 844 }],
	['desktop', { width: 1280, height: 900 }],
] as const;

type Shift = { value: number; at: number; sources: string[] };

declare global {
	interface Window {
		__shifts: Shift[];
	}
}

/** Records every layout shift (and what moved) from the first paint on. */
async function observeShifts(page: Page): Promise<void> {
	await page.addInitScript(() => {
		window.__shifts = [];
		const describe = (node: Node | null): string => {
			if (!(node instanceof Element)) return node ? node.nodeName : '?';
			const parts: string[] = [];
			for (let el: Element | null = node; el && parts.length < 3 && el !== document.body; el = el.parentElement) {
				const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 3).join('.') : '';
				const id = el.id ? `#${el.id}` : '';
				const view = el.getAttribute('data-view');
				parts.unshift(`${el.tagName.toLowerCase()}${id}${view ? `[${view}]` : ''}${cls ? `.${cls}` : ''}`);
			}
			return parts.join(' > ');
		};
		type LayoutShift = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node: Node | null; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[] };
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries() as LayoutShift[]) {
				if (entry.hadRecentInput) continue;
				const sources = (entry.sources ?? []).map((s) => `${describe(s.node)} (${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)}, h ${Math.round(s.previousRect.height)}→${Math.round(s.currentRect.height)})`);
				window.__shifts.push({ value: entry.value, at: Math.round(entry.startTime), sources });
			}
		}).observe({ type: 'layout-shift', buffered: true });
	});
}

/** Fast 3G, as Chrome's DevTools define it. */
async function throttle(page: Page): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Network.enable');
	await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024) / 8 * 0.9, uploadThroughput: (750 * 1024) / 8 * 0.9 });
}

/** Waits until the page has settled: its view, its images, no request for a while. */
async function settle(page: Page): Promise<void> {
	await page.locator('[data-view]').first().waitFor({ timeout: 60_000 });
	await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => undefined);
	// images in the viewport: loaded (lazy ones below it may never load)
	await expect
		.poll(
			() =>
				page.evaluate(() => {
					const inView = (el: Element) => el.getBoundingClientRect().top < innerHeight;
					return [...document.images].filter(inView).every((img) => img.complete) && ![...document.querySelectorAll('[data-media-pending]')].some(inView);
				}),
			{ timeout: 60_000 },
		)
		.toBe(true);
	await page.waitForTimeout(1500);
}

function report(name: string, shifts: Shift[]): { cls: number; text: string } {
	const cls = shifts.reduce((sum, s) => sum + s.value, 0);
	const text = [`${name}: CLS ${cls.toFixed(4)}`, ...shifts.map((s) => `  ${s.value.toFixed(4)} at ${s.at} ms: ${s.sources.join(' | ')}`)].join('\n');
	if (process.env.E2E_CLS_REPORT) process.stdout.write(`${text}\n`);
	return { cls, text };
}

test.describe('layout shift on a cold first visit (Fast 3G)', () => {
	test.describe.configure({ timeout: 180_000 });
	for (const [size, viewport] of SIZES) {
		for (const [name, path] of PAGES) {
			test(`${name} (${path}), ${size}`, async ({ page }) => {
				await page.setViewportSize(viewport);
				await observeShifts(page);
				await throttle(page);
				await page.goto(path);
				await settle(page);
				const { cls, text } = report(`CLS ${size} ${path}`, await page.evaluate(() => window.__shifts));
				expect(cls, text).toBeLessThan(CLS_MAX);
			});
		}

		test(`a client navigation to a page not fetched yet shows a skeleton, then the page, ${size}`, async ({ page }) => {
			const target = '/en/recipes/pretzels';
			// no prefetch of the page gets through before the click; after it, its answer takes two seconds
			let clicked = false;
			await page.route('**/rest/v1/rpc/cms_resolve', async (route) => {
				if ((route.request().postDataJSON() as { p_path?: string } | null)?.p_path === target) {
					if (!clicked) return route.abort();
					await new Promise((r) => setTimeout(r, 2000));
				}
				await route.fallback();
			});
			await page.setViewportSize(viewport);
			await observeShifts(page);
			await page.goto('en/recipes');
			await settle(page);
			await throttle(page);
			await page.evaluate(() => (window.__shifts = []));
			clicked = true;
			await page.locator(`[data-view="listing"] article h2 a[href$="${target}"]`).evaluate((a: HTMLAnchorElement) => a.click());
			await page.locator('main [data-skeleton]').waitFor({ timeout: 10_000 });
			await page.locator('[data-view="entry"]').waitFor({ timeout: 60_000 });
			await settle(page);
			const { cls, text } = report(`CLS ${size} client navigation`, await page.evaluate(() => window.__shifts));
			expect(cls, text).toBeLessThan(CLS_MAX);
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		});
	}
});
