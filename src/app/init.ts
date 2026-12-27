// Boot, after the bundle has loaded: validates the config, takes the shell and the first page the boot
// script asked for, sets up the CMS client and the router, and loads the page's messages meanwhile.
import type { Boot } from '@/boot/start';
import { followHandoff, lendToken } from '@/auth/borrowed';
import { cmsPath, injectTheme, trustsFragment, withoutVaultFonts } from '@/boot/start';
import { initCms, type Cms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { langOf } from '@/cms/site';
import { validation } from '@/cms/validation';
import { loadMessages } from '@/i18n/messages';
import type { Prefetcher } from '@/router/prefetch';
import { createRouter, type Router } from '@/router/router';
import { preloadView } from '@/views/registry';
import { reportRoute } from './route-report';
import { scopedPage } from './scoped-pages';

export class UnknownSiteError extends Error {
	override name = 'UnknownSiteError';
	constructor(readonly vaultId: string) {
		super(`The CMS has no site for the vault id "${vaultId}"`);
	}
}

/** cms_resolve sent the reader round in redirects (route history that points in a circle). */
export class RedirectLoopError extends Error {
	override name = 'RedirectLoopError';
}

/**
 * Pages kept in memory: the preview warms the whole site (up to 300 pages, src/app/warm-up.ts), a public
 * site its menus' targets (up to 48); a few more for the pages the reader opens.
 */
export const pageCacheSize = (preview: boolean | undefined) => (preview ? 320 : 64);

export type App = { cms: Cms; router: Router; prefetcher: Prefetcher };

/** The language the address seems to be in before the shell is known (its first segment). */
export const guessLang = (path: string) => /^\/([a-z]{2,3})(?:[-/]|$)/i.exec(path)?.[1]?.toLowerCase() ?? 'en';

export async function init(boot: Boot, win: Window = window): Promise<App> {
	// no waterfalls: the strings, the validation (zod) and the first page's view load while the config and
	// the shell are awaited
	const validate = validation();
	const loc = win.location;
	const messages = loadMessages(guessLang(cmsPath(loc, win.document.baseURI, loc.hash.startsWith('#/'))));
	messages.catch(() => undefined);
	void boot.resolve.then((answer) => answer.status === 200 && preloadView((answer.body as { kind?: unknown } | null)?.kind));
	// the preview's lent sign-in leaves the config: src/auth/borrowed.ts holds (and refreshes) it
	// the names of the CMS's API, which the boot script chose from cms_api_version() (src/cms/naming.ts)
	const raw = await boot.config;
	const { accessToken, ...config } = (await validate).parseConfig(raw, await boot.naming);
	if (accessToken) lendToken(accessToken);
	// a share link (?share=, #share=) or a sign-in's answer (?code=, errors, old #access_token= links): it
	// leaves the address before the router reads it (src/auth/share.ts)
	const share = /[?&#](share|code|access_token|error_description)=/.test(win.location.href) ? (await import('@/auth/share')).takeShare(win, config) : null;
	const router = createRouter(win, config.router);
	// a new lent token arrives in the fragment; taken out before the router (started below) reads it
	if (trustsFragment(win.location)) {
		// `#cms=…` alone: the route on screen (hash mode), or the anchor on screen (history mode)
		const keep = () => {
			const { path, search, anchor } = router.location();
			return config.router === 'hash' ? `#${path}${search}` : anchor ? `#${encodeURIComponent(anchor)}` : '';
		};
		followHandoff(win, config, keep);
	}
	const path = router.location().path;
	const shell = await (await validate).loadShell(config, boot.shell);
	if (!shell.sites.length) throw new UnknownSiteError(config.vaultId);
	injectTheme(withoutVaultFonts(shell.theme_css), win.document);
	const pages = createPages(config, { ...share, max: pageCacheSize(config.preview), scoped: scopedPage });
	if (boot.path && !share) pages.seed(boot.path, boot.resolve);
	const cms = initCms(config, shell, pages);
	await Promise.all([messages, loadMessages(langOf(shell, path))]);
	router.start();
	// the preview's parent frame learns the route (src/app/route-report.ts)
	reportRoute(win, router, config.preview);
	return { cms, router, prefetcher: lazyPrefetch(win, router, (p) => pages.prefetch(p)) };
}

/**
 * Link prefetching, as its own chunk: the first page does not need it to paint (.size-limit.js counts
 * only what it does need). observe() calls made before the chunk is there are kept for it.
 */
export function lazyPrefetch(win: Window, router: Router, prefetch: (path: string) => Promise<unknown>): Prefetcher {
	let real: Prefetcher | undefined;
	let stopped = false;
	const roots: (ParentNode | undefined)[] = [];
	void import('@/router/prefetch').then(({ startPrefetch }) => {
		if (stopped) return;
		real = startPrefetch(win, router, { prefetch });
		for (const root of roots.splice(0)) real.observe(root);
	});
	return {
		observe: (root) => (real ? real.observe(root) : void roots.push(root)),
		stop: () => {
			stopped = true;
			real?.stop();
		},
	};
}
