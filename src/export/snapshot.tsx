// The renderer itself (src/export/render.tsx loads it once the app's globals are set up: the app's
// modules read `window` when they load).
import { vaultArg } from '@/cms/naming';
import { StrictMode } from 'react';
import { prerender } from 'react-dom/static';
import { App } from '@/app/app';
import { scopedPage } from '@/app/scoped-pages';
import { injectTheme, rpc, withoutVaultFonts } from '@/boot/start';
import type { Config } from '@/boot/config';
import { initCms } from '@/cms/client';
import type { Shell } from '@/cms/contract';
import { createPages } from '@/cms/pages';
import type { Resolved } from '@/cms/schemas';
import { homeRedirect, langOf, siteFor } from '@/cms/site';
import { loadShell } from '@/cms/shell';
import { faviconOf } from '@/components/site/site-favicon';
import { textDirection } from '@/i18n/direction';
import { loadMessages } from '@/i18n/messages';
import { setCopyResolver } from '@/media/copies';
import { isSvg, type Signable } from '@/media/sign';
import { createRouter } from '@/router/router';
import { applyHead, buildHead } from '@/seo/apply';
import { copyName, snapshotPage, svgToken } from './files';
import { element } from '@/lib/dom';
import { altImages, withoutSocialImage } from './alt';

export type RenderConfig = Pick<Config, 'supabaseUrl' | 'key' | 'vaultId' | 'naming'>;

export type Rendered =
	/** `media`: the files to copy next to the pages; `svgs`: the SVG files, whose svgToken in `html` the caller replaces with a data: URL */
	| { kind: 'page'; html: string; media: Signable[]; svgs: Signable[]; noindex: boolean }
	| { kind: 'redirect'; to: string }
	| { kind: 'skip'; reason: string };

export type Renderer = { shell: Shell; render(path: string): Promise<Rendered> };

/**
 * `images`: `copy` (the default) names a copy of each image the page shows, for the caller to write;
 * `alt` (the machine version) shows each as its alt text and lists no files (src/export/alt.ts).
 */
export type RenderOptions = { images?: 'copy' | 'alt' };

/**
 * The renderer of one site. `template` is the build's index.html with the site's <base href>; `origin` the
 * site's origin (`https://knifflig.github.io`). Fails when the CMS does not answer.
 */
export async function startRenderer(win: Window & { happyDOM?: { setURL(url: string): void } }, config: RenderConfig, template: string, origin: string, base: string, options: RenderOptions = {}): Promise<Renderer> {
	const alt = options.images === 'alt';
	// the head holds only the site's <base> (built as an element: no HTML is parsed)
	const baseTag = element(win.document, 'base');
	baseTag.setAttribute('href', base);
	win.document.head.replaceChildren(baseTag);
	const shell = await loadShell(config, rpc(config, 'cms_shell', vaultArg(config), null));
	if (!shell.sites.length) throw new Error(`The CMS has no site for the vault id "${config.vaultId}"`);
	const pages = createPages(config, { max: 4096, scoped: scopedPage });
	const cms = initCms(config, shell, pages);
	const prefetcher = { observe: () => undefined, stop: () => undefined };

	async function render(path: string): Promise<Rendered> {
		const redirect = homeRedirect(shell, path);
		if (redirect) return { kind: 'redirect', to: redirect };
		const url = `${origin}${base}${path.replace(/^\/+/, '')}`;
		if (win.happyDOM) win.happyDOM.setURL(url);
		else win.history.replaceState(null, '', url);
		let page: Resolved;
		page = await pages.load(path);
		if (page.kind === 'redirect') return { kind: 'redirect', to: page.to_path };
		if (page.kind !== 'entry' && page.kind !== 'listing') return { kind: 'skip', reason: page.kind };
		const lang = 'lang' in page && typeof page.lang === 'string' ? page.lang : langOf(shell, path);
		await Promise.all([loadMessages(lang), loadMessages('en')]);
		const used = new Map<string, Signable>();
		const svgs = new Map<string, Signable>();
		setCopyResolver((row) => {
			if (isSvg(row)) {
				svgs.set(row.key, row);
				return svgToken(row.key, row.version);
			}
			used.set(row.key, row);
			return copyName(row.key, row.version);
		});
		const router = createRouter(win, 'history');
		const errors: unknown[] = [];
		const { prelude } = await prerender(
			<StrictMode>
				<App cms={cms} router={router} prefetcher={prefetcher} />
			</StrictMode>,
			// every boundary in place: React outlines a large one by default, to be put in by a script
			{ onError: (error) => void errors.push(error), progressiveChunkSize: Number.POSITIVE_INFINITY },
		);
		const body = await new Response(prelude as ReadableStream).text();
		if (errors.length) throw new Error(`${path}: ${String(errors[0])}`, { cause: errors[0] });
		page = pages.peek(path) ?? page;

		const built = buildHead({ shell, lang, path, page, config: cms.config, href: router.href, baseURI: win.document.baseURI });
		const spec = alt ? withoutSocialImage(built) : built;
		const scratch = new (win as typeof window).DOMParser().parseFromString('<!doctype html><html><head></head><body></body></html>', 'text/html');
		applyHead(spec, scratch);
		const favicon = faviconOf(siteFor(shell, lang)?.favicon);
		if (favicon) scratch.head.append(element(scratch, 'link', { rel: 'icon', href: favicon }));
		injectTheme(withoutVaultFonts(shell.theme_css), scratch);
		const theme = scratch.getElementById('cms-theme')?.textContent ?? '';
		scratch.getElementById('cms-theme')?.remove();
		if (alt) {
			const html = snapshotPage(template, { lang, dir: textDirection(lang), head: scratch.head.innerHTML, theme, body: altImages(body, win as typeof window), copies: {} });
			return { kind: 'page', html, media: [], svgs: [], noindex: spec.robots !== null };
		}
		const copies = Object.fromEntries([...used.values()].map((row) => [row.key, [row.version ?? '', copyName(row.key, row.version)] as [string, string]]));
		const html = snapshotPage(template, { lang, dir: textDirection(lang), head: scratch.head.innerHTML, theme, body, copies });
		return { kind: 'page', html, media: [...used.values()], svgs: [...svgs.values()], noindex: spec.robots !== null };
	}

	return { shell, render };
}
