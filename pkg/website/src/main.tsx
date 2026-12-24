// The app's entry: takes what the boot script started (window.__cms), sets up the CMS client and the
// router, and renders the site; until then index.html's skeleton stays. A boot failure shows a message
// that says what to do. A published page (<html data-cms-snapshot>, pkg/website/src/export) holds a snapshot of
// itself in #root, which its inline script hid before the first paint: the app renders into a hidden
// container in front of it and shows its render in its place once the page has settled
// (src/app/reveal.ts); a boot failure there, or a chunk of the waiting state that does not load, shows the
// snapshot at once instead (the page's inline script's function, so that it needs nothing that failed).
// While the snapshot is in the page its links are the browser's (data-router-ignore): a click loads the
// published page it links to, never a page of the hidden app.
import { lazy, StrictMode, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { getBoot } from '@/boot/index';
import { App } from '@/app/app';
import { ErrorBoundary } from '@/app/error-boundary';
import { guessLang, init } from '@/app/init';
import { element as newElement } from '@/lib/dom';
import './styles.css';

// only loaded when boot fails
const Fatal = lazy(() => import('@/app/fatal').then((m) => ({ default: m.Fatal })));

const element = document.getElementById('root');

/** Shows a published page's snapshot (src/export/files.ts WAIT); without its inline script, by itself. */
function showSnapshot(reason: string): void {
	if (window.__cmsShowSnapshot) return window.__cmsShowSnapshot(reason);
	document.documentElement.removeAttribute('data-cms-wait');
}

// only on a published page: the waiting state and its copies of the page's images
const published = element && document.documentElement.hasAttribute('data-cms-snapshot') ? Promise.all([import('@/app/reveal'), import('@/media/copies'), import('@/media/signer')]) : null;
if (element) {
	let target = element;
	if (published) {
		// laid out like the page (so measuring works) but invisible (the page's CSS for #cms-app,
		// src/export/files.ts WAIT), in front of the snapshot, so that lookups by id and the first <main>
		// find the app's own elements
		target = newElement(document, 'div', { id: 'cms-app' });
		element.before(target);
		element.setAttribute('data-router-ignore', '');
	}
	const root = createRoot(target);
	const render = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>);
	const fatal = (error: unknown) => (
		<Suspense>
			<Fatal error={error} lang={guessLang(`/${location.pathname.slice(new URL(document.baseURI).pathname.length)}`)} />
		</Suspense>
	);
	const copies = published?.then(([, copies]) => copies.readPageCopies(document));
	Promise.all([getBoot().then(init), copies]).then(
		([{ cms, router, prefetcher }]) => {
			// once (StrictMode runs the App's state initialiser twice in development)
			let waiting = false;
			const onShown =
				published &&
				((shown: Promise<void>) => {
					if (waiting) return undefined;
					waiting = true;
					return published.then(([reveal, , media]) => reveal.waitForPage(window, element, target, router, shown, () => !media.signer().idle()));
				});
			render(
				<ErrorBoundary fallback={fatal}>
					<App cms={cms} router={router} prefetcher={prefetcher} onShown={onShown ?? undefined} />
				</ErrorBoundary>,
			);
		},
		(error: unknown) => (published ? showSnapshot(`the app could not start (${String(error)})`) : render(fatal(error))),
	);
}
