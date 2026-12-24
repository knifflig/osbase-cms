'use no memo';
// 'use no memo' (here and in the shell components on the first page: src/app/shell/*, the header's
// src/components/site/* parts) keeps the React Compiler out of these files. They render rarely and hold
// little state, so its memoisation gains nothing there, while its output costs about 3.4 kB gzip of the
// first page's 90 kB budget (.size-limit.js). Views and lazy chunks keep the compiler.
// The app shell: header, the main area with the view of the resolved page, footer. Navigation renders a
// cached page at once (revalidated in the background, src/cms/pages.ts); an uncached one keeps the last
// page on screen, marked busy, until it arrives. A redirect navigates; an address without a home page of
// its own goes to the home it borrows before asking the CMS.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
import { IntlProvider, useTranslations } from 'use-intl';
import { injectTheme, withoutVaultFonts } from '@/boot/start';
import type { Cms } from '@/cms/client';
import type { Resolved } from '@/cms/schemas';
import { scopeOf } from '@/cms/scope';
import { shapeOf } from '@/cms/shapes';
import { homeRedirect, langOf, showsTitles } from '@/cms/site';
import { textDirection } from '@/i18n/direction';
import { loadMessages, useMessages } from '@/i18n/messages';
import { startLive } from '@/live/start';
import { RouterContext, useLocation, useRouter } from '@/router/context';
import type { Prefetcher } from '@/router/prefetch';
import type { Location, Router } from '@/router/router';
import { useHead } from '@/seo/use-head';
import { views } from '@/views/registry';
import type { AnyViewProps } from '@/views/types';
import { ErrorBoundary } from './error-boundary';
import { RedirectLoopError } from './init';
import { LanguageSwitcher } from './shell/language-switcher';
import { SiteFooter } from './shell/site-footer';
import { SiteHeader } from './shell/site-header';
import { ChunkPending, PageSkeleton } from './skeletons';

// the component gallery (/_ui) exists only in development: production builds drop it and all it imports
// what a page shows when it cannot be shown: only loaded when that happens
// the banner over a shared draft (src/auth/preview-banner.tsx)
const PreviewBanner = lazy(() => import('@/auth/preview-banner'));
const Problem = lazy(() => import('./fatal').then((m) => ({ default: m.Problem })));

const MAX_REDIRECTS = 10;
/** How long the last page stays while the next one loads before a skeleton takes its place. */
const SLOW_MS = 300;

const Gallery = import.meta.env.DEV ? lazy(() => import('@/gallery/gallery')) : null;

/** The site, once boot is done (src/app/init.ts started the router and link prefetching). */
export function App({ cms, router, prefetcher, onShown }: { cms: Cms; router: Router; prefetcher: Prefetcher; onShown?: (shown: Promise<void>) => Promise<void> | undefined }) {
	// settles once the first page's view, or the message shown in its place, has committed (Rendered,
	// Shown): the warm-up waits for
	// it; on a published page it waits until that page is on screen (`onShown`, src/app/reveal.ts), so its
	// reads never hold the page back
	const [firstView] = useState(() => {
		let done: () => void = () => undefined;
		const shown = new Promise<void>((resolve) => (done = resolve));
		return { shown: onShown?.(shown) ?? shown, done };
	});
	useEffect(() => {
		let stopLive: () => void = () => undefined;
		let stopWarmUp = false;
		let warmUp: { stop(): void } | undefined;
		// live updates, the other languages' strings and the warm-up (its own chunk: reads the pages a
		// reader may open next into memory, in idle time) wait until the first page has painted
		const idle = window.setTimeout(() => {
			stopLive = startLive(cms);
			for (const site of cms.shell().sites) void loadMessages(site.lang);
			void firstView.shown
				.then(() => import('./warm-up'))
				.then(
					(m) => {
						if (!stopWarmUp) warmUp = m.warmUpSite(cms, router);
					},
					() => undefined,
				);
		}, 0);
		return () => {
			window.clearTimeout(idle);
			stopLive();
			stopWarmUp = true;
			warmUp?.stop();
		};
	}, [cms, router, firstView]);
	return (
		<RouterContext value={router}>
			{/* a language whose strings are not loaded yet suspends the site for that moment */}
			<Suspense>
				<Site cms={cms} prefetcher={prefetcher} onShown={firstView.done} />
			</Suspense>
		</RouterContext>
	);
}

function Site({ cms, prefetcher, onShown }: { cms: Cms; prefetcher: Prefetcher; onShown: () => void }) {
	const router = useRouter();
	const location = useLocation();
	const shell = useSyncExternalStore(cms.subscribeShell, cms.shell, cms.shell);
	const { path } = location;
	const redirect = homeRedirect(shell, path);
	const state = useSyncExternalStore(
		cms.pages.subscribe,
		() => cms.pages.state(path),
		() => cms.pages.state(path),
	);

	useEffect(() => injectTheme(withoutVaultFonts(shell.theme_css), document), [shell.theme_css]);
	useEffect(() => {
		if (redirect) router.navigate(redirect, { replace: true });
		else if (!(import.meta.env.DEV && path === '/_ui')) cms.pages.load(path).catch(() => undefined);
	}, [cms, router, path, redirect]);

	// the last page that was ready stays on screen while the next one loads
	const [shown, setShown] = useState<{ path: string; page: Resolved } | null>(null);
	if (state.status === 'ready' && (shown?.page !== state.page || shown.path !== path)) setShown({ path, page: state.page });
	const busy = state.status === 'loading' || !!redirect;
	// a page that takes a moment: the last one gives way to a skeleton of the coming page's shape
	const [slowAt, setSlowAt] = useState<string | null>(null);
	useEffect(() => {
		if (state.status !== 'loading' || !shown || shown.path === path) return;
		const timer = window.setTimeout(() => setSlowAt(path), SLOW_MS);
		return () => window.clearTimeout(timer);
	}, [state.status, shown, path]);
	// the navigation is done: the next slow one starts its own wait
	if (slowAt !== null && !busy) setSlowAt(null);
	const waiting = busy && slowAt === path;
	const page = state.status === 'ready' ? state.page : waiting ? null : (shown?.page ?? null);
	useLayoutEffect(() => {
		if (waiting) router.restoreScroll(location);
	}, [waiting, router, location]);

	// redirects follow each other at most MAX_REDIRECTS times before the page says they go round in a circle
	const hops = useRef(0);
	const [loopAt, setLoopAt] = useState<string | null>(null);
	useEffect(() => {
		if (page?.kind !== 'redirect') hops.current = 0;
		else if (++hops.current > MAX_REDIRECTS) setLoopAt(router.location().path);
		else router.navigate(page.to_path, { replace: true });
	}, [page, router]);

	const lang = page && 'lang' in page && typeof page.lang === 'string' ? page.lang : langOf(shell, path);
	const messages = useMessages(lang);
	useHead({ shell, lang, path, page });
	useLayoutEffect(() => {
		document.documentElement.lang = lang;
		document.documentElement.dir = textDirection(lang);
	}, [lang]);

	// a category under a content base switches to its translation under the same base (src/views/scoped.ts)
	const translations = page?.kind === 'entry' ? (scopeOf(page)?.translations ?? page.entry.translations) : null;
	const languages = <LanguageSwitcher shell={shell} lang={lang} path={page && page.kind !== 'not-found' ? path : undefined} translations={translations} />;

	return (
		<IntlProvider locale={lang} messages={messages}>
			<SkipLink />
			<SiteHeader shell={shell} lang={lang} path={path} languages={languages} />
			<main id="main" tabIndex={-1} aria-busy={busy || undefined} className="min-h-[calc(100svh-var(--header-height))] outline-none">
				{busy && <Progress />}
				{page?.kind === 'entry' && 'shared' in page && (
					<Suspense fallback={<ChunkPending />}>
						<PreviewBanner page={page} />
					</Suspense>
				)}
				{Gallery && path === '/_ui' ? (
					<Suspense>
						<Gallery />
					</Suspense>
				) : loopAt === path ? (
					<Suspense fallback={<ChunkPending />}>
						<Problem error={new RedirectLoopError()} />
						<Shown onShown={onShown} />
					</Suspense>
				) : state.status === 'error' ? (
					<Suspense fallback={<ChunkPending />}>
						<Problem error={state.error} retry={() => void cms.pages.retry(path).catch(() => undefined)} />
						<Shown onShown={onShown} />
					</Suspense>
				) : page && page.kind !== 'redirect' ? (
					<ErrorBoundary key={path} fallback={(error) => (
							<Suspense fallback={<ChunkPending />}>
								<Problem error={error} />
								<Shown onShown={onShown} />
							</Suspense>
						)}>
						<Suspense fallback={<PageSkeleton shape={shapeOf(path, page)} untitled={!showsTitles(shell, lang)} />}>
							<View page={page} shell={shell} lang={lang} location={location} />
							<Rendered location={location} ready={state.status === 'ready'} prefetcher={prefetcher} onShown={onShown} />
						</Suspense>
					</ErrorBoundary>
				) : (
					<PageSkeleton shape={shapeOf(path)} untitled={!showsTitles(shell, lang)} />
				)}
			</main>
			<SiteFooter shell={shell} lang={lang} version={cms.config.pluginVersion ?? __APP_VERSION__} />
		</IntlProvider>
	);
}

function View({ page, shell, lang, location }: AnyViewProps) {
	// each kind has its own view; the registry's types tie a view to its page shape
	const Component = views[page.kind] as ComponentType<AnyViewProps>;
	return <Component page={page} shell={shell} lang={lang} location={location} />;
}

/** Runs after the view has committed: the scroll position for this history entry, then link prefetching. */
function Rendered({ location, ready, prefetcher, onShown }: { location: Location; ready: boolean; prefetcher: Prefetcher; onShown: () => void }) {
	const router = useRouter();
	useLayoutEffect(() => {
		if (!ready) return;
		router.restoreScroll(location);
		prefetcher.observe();
		onShown();
	}, [router, location, ready, prefetcher, onShown]);
	return null;
}

/**
 * Runs once a page that ends in a message (a failed read, a view that failed, redirects in a circle) has
 * committed: that message is what the reader is shown, as the page (a published page shows it in place
 * of its snapshot: a current error is truer than an old page).
 */
function Shown({ onShown }: { onShown: () => void }) {
	useLayoutEffect(() => onShown(), [onShown]);
	return null;
}

function SkipLink() {
	const t = useTranslations('Shell');
	return (
		<a href="#main" data-router-ignore className="sr-only rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50">
			{t('skipToContent')}
		</a>
	);
}

function Progress() {
	const t = useTranslations('App');
	return (
		<div role="progressbar" aria-label={t('loading')} className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
			<div className="h-full w-1/3 animate-[cms-progress_1s_ease-in-out_infinite] bg-signal motion-reduce:animate-none" />
		</div>
	);
}
