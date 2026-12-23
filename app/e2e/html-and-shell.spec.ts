// API 2.4 in the built app (Crumb & Co, the mockups vault): HTML in notes (a hero with two columns and an
// animated SVG from the vault), pages without their title block, "On this page" staying on the page in
// both routers, the menus' orientation, the dark scheme's logo and the footer's reference to osBase CMS.
// The CMS under test may not send the 2.4 fields yet, so each test adds them to the real answers on their
// way to the page (as theme.spec.ts does). E2E_SHOTS=<dir> saves the screenshots at 390 and 1280 px.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const PAGE = 'en/about';
const SVG_NAME = 'hero-card.svg';
// a card that floats and tilts (not with reduced motion), like the docs' hero card
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" width="480" height="360">
<style>
.card{transform-origin:240px 180px;animation:float 1.2s ease-in-out infinite alternate}
@keyframes float{from{transform:translateY(-14px) rotate(-6deg)}to{transform:translateY(14px) rotate(4deg)}}
@media (prefers-reduced-motion: reduce){.card{animation:none}}
</style>
<g class="card"><rect x="110" y="70" width="260" height="200" rx="18" fill="#1b242c"/><circle cx="240" cy="170" r="48" fill="#e8622c"/><text x="240" y="188" font-size="54" text-anchor="middle" fill="#f4efe6" font-family="Georgia, serif">o</text></g>
</svg>`;

const HERO = [
	'<div class="cms-hero" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: 2.5rem; align-items: center; margin-block: 1rem 3rem">',
	'<div>',
	'',
	'# <span style="font-family: Georgia, serif; font-size: clamp(2.2rem, 1.6rem + 3vw, 3.4rem); line-height: 1.1">Write in Obsidian.<br>Publish on your site.</span>',
	'',
	'<span style="color: var(--ink-muted); font-size: 1.125rem">Choose which notes your website can read from Supabase.</span>',
	'',
	'<p style="line-height: 2.2; font-size: 1.125rem; font-weight: 600">',
	'<a href="/en/journal" style="color: var(--signal); text-decoration: none; border-bottom: 1.5px solid var(--signal); padding-bottom: 2px">Read the journal</a> <span style="color: var(--signal)">→</span><br>',
	'<a href="/en/baking-guide" style="color: var(--signal); text-decoration: none; border-bottom: 1.5px solid var(--signal); padding-bottom: 2px">Open the baking guide</a> <span style="color: var(--signal)">→</span>',
	'</p>',
	'',
	'</div>',
	'<div>',
	'',
	`<img src="${SVG_NAME}" alt="The osBase card" style="width: 100%; max-width: 30rem; height: auto">`,
	'',
	'</div>',
	'</div>',
	'',
	'Crumb & Co is a small bakery. <img src=x onerror="window.hacked = true"> <script>window.hacked = true</script>',
	'',
	'<iframe srcdoc="<script>parent.hacked = true</script>"></iframe>',
].join('\n');

const LONG = [
	'# About us',
	'',
	'We bake bread every day.',
	...['Our story', 'The team', 'Grow your site', 'Visit us'].flatMap((h, n) => [
		`## ${h}`,
		'',
		...Array.from({ length: 6 }, () => 'Flour, water and salt, folded through the night and baked in the morning. '.repeat(4)),
		'',
		`### Part ${n + 1}`,
		'',
		...Array.from({ length: 4 }, () => 'A slow dough tastes better and keeps longer. '.repeat(5)),
		'',
	]),
].join('\n');

type Json = Record<string, unknown>;
type Site = Json & { lang: string };

/** Changes every cms_shell answer on its way to the page. */
async function shellWith(page: Page, change: (shell: Json & { sites: Site[] }) => void) {
	await page.route('**/rest/v1/rpc/cms_shell', async (route) => {
		const response = await route.fetch();
		const answer = JSON.parse(await response.text());
		change(answer);
		await route.fulfill({ response, json: answer });
	});
}

/** Changes the cms_resolve answer of one address on its way to the page. */
async function entryWith(page: Page, path: string, change: (answer: Json & { entry: Json; media: Json[] }) => void) {
	await page.route('**/rest/v1/rpc/cms_resolve', async (route) => {
		if (route.request().method() !== 'POST' || (route.request().postDataJSON() as { p_path?: string }).p_path !== path) return route.fallback();
		const response = await route.fetch();
		const answer = JSON.parse(await response.text());
		if (answer.kind === 'entry') change(answer);
		await route.fulfill({ response, json: answer });
	});
}

/** The page's answer with the hero as its body, and the animated SVG as one of its files (signed and served here). */
async function withHero(page: Page) {
	let svgKey = '';
	await entryWith(page, `/${PAGE}`, (answer) => {
		const cover = answer.media.find((m) => m.key === answer.entry.cover) ?? answer.media[0];
		svgKey = String(cover?.key).replace(/[^/]+$/, 'aGVyby1jYXJkLnN2Zw.svg');
		answer.media.push({ ...cover, key: svgKey, name: SVG_NAME, mime: 'image/svg+xml', width: 480, height: 360, alt: null, caption: null, credit: null, download: `storage/v1/object/authenticated/vault-attachments/${svgKey}` });
		answer.entry.cover = null;
		answer.entry.body = HERO;
	});
	await page.route('**/storage/v1/object/sign/**', async (route) => {
		const request = route.request();
		if (request.method() === 'GET') {
			if (!request.url().includes('aGVyby1jYXJkLnN2Zw')) return route.fallback();
			return route.fulfill({ status: 200, contentType: 'text/plain', body: SVG });
		}
		const { paths } = request.postDataJSON() as { paths: string[] };
		const mine = paths.filter((p) => p.includes('aGVyby1jYXJkLnN2Zw'));
		const rest = paths.filter((p) => !mine.includes(p));
		const real = rest.length ? ((await (await route.fetch({ postData: JSON.stringify({ ...request.postDataJSON(), paths: rest }) })).json()) as Json[]) : [];
		await route.fulfill({ json: [...real, ...mine.map((p) => ({ path: p, signedURL: `/object/sign/vault-attachments/${p}?token=e2e`, error: null }))] });
	});
	return () => svgKey;
}

/** The element's box (it must be on the page). */
async function box(locator: ReturnType<Page['locator']>) {
	const b = await locator.boundingBox();
	if (!b) throw new Error('the element has no box');
	return b;
}

const shots = process.env.E2E_SHOTS;
async function shoot(page: Page, name: string, locator?: ReturnType<Page['locator']>) {
	if (!shots) return;
	mkdirSync(shots, { recursive: true });
	const width = page.viewportSize()?.width ?? 0;
	const path = join(shots, `${name}-${width}.png`);
	// the page's images in, so the picture shows them
	await page.waitForFunction(() => !document.querySelector('[data-media-pending]') && [...document.images].every((i) => i.complete), undefined, { timeout: 10_000 }).catch(() => undefined);
	if (locator) await locator.screenshot({ path, animations: 'allow' });
	else await page.screenshot({ path, animations: 'allow' });
}

// prefetches and the warm-up may still be on their way through the routes
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

for (const width of [390, 1280]) {
	test.describe(`at ${width} px`, () => {
		test.use({ viewport: { width, height: width < 600 ? 844 : 900 } });

		test('an HTML hero: two columns (stacked on a phone), styled links, the animated SVG card from the vault, no script', async ({ page }) => {
			await shellWith(page, (shell) => {
				shell.sites = shell.sites.map((s) => ({ ...s, show_titles: false }));
			});
			await withHero(page);
			await page.goto(PAGE);
			const hero = page.locator('.prose .cms-hero');
			await expect(hero).toBeVisible();
			await expect(hero.locator('h1')).toContainText('Write in Obsidian.');
			const [text, image] = [hero.locator(':scope > div').nth(0), hero.locator(':scope > div').nth(1)];
			const card = image.locator('img[alt="The osBase card"]');
			await expect(card).toHaveAttribute('src', /^data:image\/svg\+xml,/);
			await expect.poll(() => card.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
			const a = await box(text);
			const b = await box(image);
			if (width >= 1024) expect(b.x).toBeGreaterThan(a.x + a.width - 1);
			else expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1);
			// the links read the theme's signal colour, and lead into the site
			const link = hero.getByRole('link', { name: 'Read the journal' });
			const signal = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--signal'));
			expect(signal).not.toBe('');
			await expect(link).toHaveAttribute('href', /\/en\/journal$/);
			// the sanitizer: no frame, no script, no handler reached the page, and none ran
			await expect(page.locator('.prose')).toContainText('Crumb & Co is a small bakery.');
			await expect(page.locator('.prose iframe, .prose script, [onerror]')).toHaveCount(0);
			expect(await page.evaluate(() => (window as { hacked?: boolean }).hacked)).toBeUndefined();
			// the SVG's own CSS animation runs inside the image
			await card.scrollIntoViewIfNeeded();
			const first = await card.screenshot({ animations: 'allow' });
			await page.waitForTimeout(500);
			const second = await card.screenshot({ animations: 'allow' });
			expect(first.equals(second)).toBe(false);
			await shoot(page, 'html-hero');
			await link.click();
			await expect(page).toHaveURL(/\/en\/journal$/);
		});

		test('a note\'s fixed overlay stays inside the body: the header stays clickable', async ({ page }) => {
			await entryWith(page, `/${PAGE}`, (answer) => {
				answer.entry.body = [
					'Before the overlay.',
					'',
					'<div data-overlay class="fixed inset-0 z-50 h-screen w-screen" style="position: fixed; inset: 0; z-index: 99999; top: 0; left: 0; width: 100vw; height: 100vh; background: rgb(200, 0, 0)">overlay</div>',
					'',
					'After the overlay.',
				].join('\n');
			});
			await page.goto(PAGE);
			const prose = page.locator('.prose').first();
			const overlay = prose.locator('[data-overlay]');
			await expect(overlay).toBeVisible();
			// neither its classes nor its style made it fixed
			expect(await overlay.evaluate((el) => getComputedStyle(el).position)).toBe('static');
			await expect(overlay).not.toHaveAttribute('class', /fixed|inset|z-50/);
			const p = await box(prose);
			const o = await box(overlay);
			// in the flow of the body (its width may run past it: 100vw is a size a note may set), under the header
			expect(o.x).toBeGreaterThanOrEqual(p.x - 1);
			expect(o.y).toBeGreaterThanOrEqual(p.y - 1);
			const top = await box(page.getByRole('banner'));
			expect(o.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
			// and should something fixed get into the body, the body contains it: laid out in its box, under the header
			expect(await prose.evaluate((el) => getComputedStyle(el).contain)).toContain('layout');
			const fixed = await prose.evaluate((el) => {
				const probe = document.createElement('div');
				probe.style.cssText = 'position:fixed;inset:0;z-index:2147483647';
				el.append(probe);
				const b = probe.getBoundingClientRect();
				const r = el.getBoundingClientRect();
				return { top: b.top - r.top, left: b.left - r.left, width: b.width - r.width };
			});
			expect(Math.abs(fixed.top)).toBeLessThan(1);
			expect(Math.abs(fixed.left)).toBeLessThan(1);
			expect(Math.abs(fixed.width)).toBeLessThan(1);
			await page.evaluate(() => window.scrollTo(0, 0));
			const header = await box(page.getByRole('banner'));
			const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('header'), { x: header.x + header.width / 2, y: header.y + header.height / 2 });
			expect(hit).toBe(true);
			const home = page.getByRole('banner').getByRole('link').first();
			await home.click();
			await expect(page).not.toHaveURL(new RegExp(`/${PAGE}$`));
		});

		test('a page without its title block: the note\'s own # is the only h1; the document title stays', async ({ page }) => {
			await shellWith(page, (shell) => {
				shell.sites = shell.sites.map((s) => ({ ...s, show_titles: false }));
			});
			await entryWith(page, `/${PAGE}`, (answer) => {
				answer.entry.body = '# We are Crumb & Co\n\nA small neighbourhood bakery.\n\n## Our story\n\nIt started with one oven.';
			});
			await page.goto(PAGE);
			await expect(page.locator('main h1')).toHaveText('We are Crumb & Co');
			await expect(page.locator('main h1')).toHaveCount(1);
			await expect(page.locator('article[data-titled="false"]')).toBeVisible();
			await expect(page).toHaveTitle(/About us/);
			await shoot(page, 'page-without-title');
		});

		test('the footer reference: built with osBase CMS, the version, a star link that asks GitHub nothing', async ({ page }) => {
			const github: string[] = [];
			page.on('request', (r) => {
				if (r.url().includes('github')) github.push(r.url());
			});
			await page.goto(PAGE);
			const reference = page.locator('footer [data-reference]');
			await expect(reference).toContainText('Built with osBase CMS in Obsidian');
			await expect(reference).toContainText(/v\d+\.\d+\.\d+/);
			const star = reference.getByRole('link', { name: /Star on GitHub/ });
			await expect(star).toHaveAttribute('href', 'https://github.com/knifflig/osbase-cms');
			await expect(star).toHaveAttribute('target', '_blank');
			const r = await box(reference);
			const nav = await box(page.locator('footer nav'));
			// beside the menu on a wide screen, on the right; under it on a phone
			if (width >= 768) expect(r.x).toBeGreaterThan(nav.x + nav.width - 1);
			else expect(r.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
			expect(github).toEqual([]);
			await page.locator('footer').scrollIntoViewIfNeeded();
			await shoot(page, 'footer-reference', page.locator('footer'));
		});

		test('the dark logo in the dark scheme, by the system and by the theme toggle', async ({ page }) => {
			const logo = (fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 28" width="160" height="28"><text x="0" y="22" font-family="Georgia, serif" font-size="24" fill="${fill}">Crumb &amp; Co</text></svg>`;
			await page.route('**/e2e-logo-light.svg', (route) => route.fulfill({ contentType: 'image/svg+xml', body: logo('#1b242c') }));
			await page.route('**/e2e-logo-dark.svg', (route) => route.fulfill({ contentType: 'image/svg+xml', body: logo('#f4efe6') }));
			const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost/').origin;
			await shellWith(page, (shell) => {
				shell.sites = shell.sites.map((s) => ({ ...s, logo: `${origin}/e2e-logo-light.svg`, logo_dark: `${origin}/e2e-logo-dark.svg`, logo_wordmark: true, logo_alt: 'Crumb & Co' }));
			});
			await page.emulateMedia({ colorScheme: 'dark' });
			await page.goto(PAGE);
			const light = page.locator('header img[data-scheme="light"]');
			const dark = page.locator('header img[data-scheme="dark"]');
			await expect(dark).toBeVisible();
			await expect(light).toBeHidden();
			await shoot(page, 'dark-logo', page.getByRole('banner'));
			// the toggle pins the other side: the light logo shows (on a phone, inside the menu sheet)
			if (width < 1024) await page.getByRole('button', { name: 'Open menu' }).click();
			await page.getByRole('button', { name: 'Switch to light mode' }).click();
			if (width < 1024) await page.keyboard.press('Escape');
			await expect(light).toBeVisible();
			await expect(dark).toBeHidden();
		});
	});
}

test.describe('"On this page" stays on the page', () => {
	for (const router of ['history', 'hash'] as const) {
		test(`in the ${router} router, a sub-item goes to its heading (it led to the home page)`, async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			if (router === 'hash')
				await page.route('**/config.json', async (route) => {
					const response = await route.fetch();
					await route.fulfill({ response, json: { ...(await response.json()), router: 'hash' } });
				});
			await entryWith(page, `/${PAGE}`, (answer) => {
				answer.entry.body = LONG;
			});
			await page.goto(router === 'hash' ? `./#/${PAGE}` : PAGE);
			const toc = page.getByRole('navigation', { name: 'On this page' }).first();
			await expect(toc).toBeVisible();
			await toc.getByRole('link', { name: 'Part 3' }).click();
			await expect(page.locator('main h3#part-3')).toBeInViewport();
			await toc.getByRole('link', { name: 'Grow your site' }).click();
			await expect(page.locator('main h2#grow-your-site')).toBeInViewport();
			const url = new URL(page.url());
			if (router === 'hash') expect(url.hash).toBe(`#/${PAGE}#grow-your-site`);
			else {
				expect(url.pathname).toMatch(new RegExp(`/${PAGE}$`));
				expect(url.hash).toBe('#grow-your-site');
			}
			await expect(page.locator('article')).toContainText('We bake bread every day.');
			// back goes to the anchor before, still on the page
			await page.goBack();
			await expect(page.locator('main h3#part-3')).toBeInViewport();
			await expect(page.locator('article')).toContainText('We bake bread every day.');
		});
	}
});

test.describe('the menus\' orientation on a wide screen', () => {
	test.use({ viewport: { width: 1440, height: 900 } });
	for (const orientation of ['left', 'middle', 'right'] as const) {
		test(`${orientation}`, async ({ page }) => {
			await shellWith(page, (shell) => {
				shell.menu_orientation = { header: orientation, footer: orientation };
			});
			await page.goto(PAGE);
			const slot = page.locator('header [data-nav-slot]');
			const list = slot.locator('nav ul').first();
			await expect(list).toBeVisible();
			const s = await box(slot);
			const l = await box(list);
			const left = l.x - s.x;
			const right = s.x + s.width - (l.x + l.width);
			if (orientation === 'left') expect(left).toBeLessThan(12);
			if (orientation === 'right') expect(right).toBeLessThan(12);
			if (orientation === 'middle') expect(Math.abs(left - right)).toBeLessThan(12);
			const footer = page.locator('footer [data-orientation]');
			await expect(footer).toHaveAttribute('data-orientation', orientation);
			const f = await box(footer);
			const n = await box(footer.locator('nav'));
			const fl = n.x - f.x;
			const fr = f.x + f.width - (n.x + n.width);
			if (orientation === 'left') expect(fl).toBeLessThan(2);
			if (orientation === 'right') expect(fr).toBeLessThan(2);
			if (orientation === 'middle') expect(Math.abs(fl - fr)).toBeLessThan(2);
		});
	}
});

test('the theme\'s link colour, type scale and line length reach a note\'s body; without them the defaults stay', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await entryWith(page, `/${PAGE}`, (answer) => {
		answer.entry.body = 'Text with [a link](https://example.com).\n\n## A heading\n\nMore text.';
	});
	await page.goto(PAGE);
	const h2 = page.locator('.prose h2').first();
	await expect(h2).toBeVisible();
	const before = await h2.evaluate((el) => getComputedStyle(el).fontSize);
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await shellWith(page, (shell) => {
		shell.theme_css = ':root{--link:rgb(140, 59, 25);--font-size-base:20px;--type-ratio:1.25;--measure:40ch}';
	});
	await entryWith(page, `/${PAGE}`, (answer) => {
		answer.entry.body = 'Text with [a link](https://example.com).\n\n## A heading\n\nMore text.';
	});
	await page.reload();
	await expect(h2).toBeVisible();
	expect(await h2.evaluate((el) => getComputedStyle(el).fontSize)).toBe('31.25px');
	expect(before).not.toBe('31.25px');
	expect(await page.locator('.prose p').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
	expect(await page.locator('.prose a').first().evaluate((el) => getComputedStyle(el).color)).toBe('rgb(140, 59, 25)');
	const width = await page.locator('.prose').first().evaluate((el) => parseFloat(getComputedStyle(el).maxWidth));
	const ch = await page.locator('.prose p').first().evaluate((el) => {
		const probe = document.createElement('span');
		probe.style.cssText = 'display:inline-block;width:40ch';
		el.parentElement?.append(probe);
		const w = probe.getBoundingClientRect().width;
		probe.remove();
		return w;
	});
	expect(Math.abs(width - ch)).toBeLessThan(1);
});

test('a custom font from the vault is signed like a CMS file; its cms-media: address never reaches the network', async ({ page }) => {
	const asked: string[] = [];
	page.on('request', (r) => asked.push(r.url()));
	let key = '';
	await entryWith(page, `/${PAGE}`, (answer) => {
		key = String(answer.media[0]?.key ?? '');
	});
	await page.goto(PAGE);
	await expect(page.locator('[data-view="entry"]')).toBeVisible();
	expect(key).not.toBe('');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await shellWith(page, (shell) => {
		shell.theme_css = `@font-face{font-family:"Vault Probe";src:url("cms-media:${key}") format("woff2");font-display:swap}\n:root{--font-display:"Vault Probe", serif}`;
	});
	await page.reload();
	// the vault fonts' rules are a constructed stylesheet of the document (src/components/site/theme-fonts.tsx)
	await expect
		.poll(() => page.evaluate(() => document.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n')))
		.toContain('/storage/v1/object/sign/vault-attachments/');
	expect(await page.evaluate(() => document.getElementById('cms-theme')?.textContent ?? '')).not.toContain('cms-media:');
	expect(asked.filter((u) => u.startsWith('cms-media:'))).toEqual([]);
});
