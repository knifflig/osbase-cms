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
import { injectTheme } from '@/boot/start';
import type { Cms } from '@/cms/client';
import type { Resolved } from '@/cms/schemas';
import { homeRedirect, langOf } from '@/cms/site';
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

// the component gallery (/_ui) exists only in development: production builds drop it and all it imports
// what a page shows when it cannot be shown: only loaded when that happens
// the banner over an editor's draft or a shared draft (src/auth/preview-banner.tsx)
const PreviewBanner = lazy(() => import('@/auth/preview-banner'));
const Problem = lazy(() => import('./fatal').then((m) => ({ default: m.Problem })));

const MAX_REDIRECTS = 10;

const Gallery = import.meta.env.DEV ? lazy(() => import('@/gallery/gallery')) : null;

/** The site, once boot is done (src/app/init.ts started the router and link prefetching). */
export function App({ cms, router, prefetcher }: { cms: Cms; router: Router; prefetcher: Prefetcher }) {
	useEffect(() => {
		let stopLive: () => void = () => undefined;
		// live updates and the other languages' strings wait until the first page has painted
		const idle = window.setTimeout(() => {
			stopLive = startLive(cms);
			for (const site of cms.shell().sites) void loadMessages(site.lang);
		}, 0);
		return () => {
			window.clearTimeout(idle);
			stopLive();
		};
	}, [cms]);
	return (
		<RouterContext value={router}>
			{/* a language whose strings are not loaded yet suspends the site for that moment */}
			<Suspense>
				<Site cms={cms} prefetcher={prefetcher} />
			</Suspense>
		</RouterContext>
	);
}

function Site({ cms, prefetcher }: { cms: Cms; prefetcher: Prefetcher }) {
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

	useEffect(() => injectTheme(shell.theme_css, document), [shell.theme_css]);
	useEffect(() => {
		if (redirect) router.navigate(redirect, { replace: true });
		else if (!(import.meta.env.DEV && path === '/_ui')) cms.pages.load(path).catch(() => undefined);
	}, [cms, router, path, redirect]);

	// the last page that was ready stays on screen while the next one loads
	const [shown, setShown] = useState<{ path: string; page: Resolved } | null>(null);
	if (state.status === 'ready' && (shown?.page !== state.page || shown.path !== path)) setShown({ path, page: state.page });
	const page = state.status === 'ready' ? state.page : (shown?.page ?? null);
	const busy = state.status === 'loading' || !!redirect;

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

	const translations = page?.kind === 'entry' ? page.entry.translations : null;
	const languages = <LanguageSwitcher shell={shell} lang={lang} path={page && page.kind !== 'not-found' ? path : undefined} translations={translations} />;

	return (
		<IntlProvider locale={lang} messages={messages}>
			<SkipLink />
			<SiteHeader shell={shell} lang={lang} path={path} languages={languages} />
			<main id="main" tabIndex={-1} aria-busy={busy || undefined} className="min-h-[60vh] outline-none">
				{busy && <Progress />}
				{page?.kind === 'entry' && (!page.entry.published || 'shared' in page) && (
					<Suspense>
						<PreviewBanner page={page} />
					</Suspense>
				)}
				{Gallery && path === '/_ui' ? (
					<Suspense>
						<Gallery />
					</Suspense>
				) : loopAt === path ? (
					<Suspense>
						<Problem error={new RedirectLoopError()} />
					</Suspense>
				) : state.status === 'error' ? (
					<Suspense>
						<Problem error={state.error} retry={() => void cms.pages.retry(path).catch(() => undefined)} />
					</Suspense>
				) : page && page.kind !== 'redirect' ? (
					<ErrorBoundary key={path} fallback={(error) => (
							<Suspense>
								<Problem error={error} />
							</Suspense>
						)}>
						<Suspense fallback={<Skeleton />}>
							<View page={page} shell={shell} lang={lang} location={location} />
							<Rendered location={location} ready={state.status === 'ready'} prefetcher={prefetcher} />
						</Suspense>
					</ErrorBoundary>
				) : (
					<Skeleton />
				)}
			</main>
			<SiteFooter shell={shell} lang={lang} />
		</IntlProvider>
	);
}

function View({ page, shell, lang, location }: AnyViewProps) {
	// each kind has its own view; the registry's types tie a view to its page shape
	const Component = views[page.kind] as ComponentType<AnyViewProps>;
	return <Component page={page} shell={shell} lang={lang} location={location} />;
}

/** Runs after the view has committed: the scroll position for this history entry, then link prefetching. */
function Rendered({ location, ready, prefetcher }: { location: Location; ready: boolean; prefetcher: Prefetcher }) {
	const router = useRouter();
	useLayoutEffect(() => {
		if (!ready) return;
		router.restoreScroll(location);
		prefetcher.observe();
	}, [router, location, ready, prefetcher]);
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

function Skeleton() {
	return (
		<div className="page-width py-(--space-title)" aria-hidden="true">
			<div className="h-4 w-24 rounded bg-muted" />
			<div className="mt-4 h-10 w-2/3 rounded bg-muted" />
			<div className="mt-6 h-4 w-full max-w-(--measure) rounded bg-muted" />
			<div className="mt-2 h-4 w-5/6 max-w-(--measure) rounded bg-muted" />
		</div>
	);
}
