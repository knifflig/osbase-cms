// Boot, after the bundle has loaded: validates the config, takes the shell and the first page the boot
// script asked for, sets up the CMS client and the router, and loads the page's messages meanwhile.
import { parseConfig } from '@/boot/config';
import type { Boot } from '@/boot/start';
import { injectTheme } from '@/boot/start';
import { initCms, type Cms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { loadShell } from '@/cms/shell';
import { langOf } from '@/cms/site';
import { loadMessages } from '@/i18n/messages';
import { startPrefetch } from '@/router/prefetch';
import { createRouter, type Router } from '@/router/router';

export class UnknownSiteError extends Error {
	override name = 'UnknownSiteError';
	constructor(readonly site: string) {
		super(`The CMS has no site "${site}"`);
	}
}

export type App = { cms: Cms; router: Router; prefetcher: ReturnType<typeof startPrefetch> };

/** The language the address seems to be in before the shell is known (its first segment). */
export const guessLang = (path: string) => /^\/([a-z]{2,3})(?:[-/]|$)/i.exec(path)?.[1]?.toLowerCase() ?? 'en';

export async function init(boot: Boot, win: Window = window): Promise<App> {
	const config = parseConfig(await boot.config);
	const router = createRouter(win, config.router);
	const path = router.location().path;
	const messages = loadMessages(guessLang(path));
	const shell = await loadShell(config, boot.shell);
	if (!shell.sites.length) throw new UnknownSiteError(config.site);
	injectTheme(shell.theme_css, win.document);
	const pages = createPages(config);
	if (boot.path) pages.seed(boot.path, boot.resolve);
	const cms = initCms(config, shell, pages);
	await Promise.all([messages, loadMessages(langOf(shell, path))]);
	router.start();
	const prefetcher = startPrefetch(win, router, { prefetch: (p) => pages.prefetch(p) });
	return { cms, router, prefetcher };
}
