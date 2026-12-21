// The app's entry: takes what the boot script started (window.__cms), sets up the CMS client and the
// router, and renders the site; until then index.html's skeleton stays. A boot failure shows a message
// that says what to do.
import { lazy, StrictMode, Suspense, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { getBoot } from '@/boot/index';
import { App } from '@/app/app';
import { ErrorBoundary } from '@/app/error-boundary';
import { guessLang, init } from '@/app/init';
import './styles.css';

// only loaded when boot fails
const Fatal = lazy(() => import('@/app/fatal').then((m) => ({ default: m.Fatal })));

const element = document.getElementById('root');
if (element) {
	const root = createRoot(element);
	const render = (node: ReactNode) => root.render(<StrictMode>{node}</StrictMode>);
	const fatal = (error: unknown) => (
		<Suspense>
			<Fatal error={error} lang={guessLang(`/${location.pathname.slice(new URL(document.baseURI).pathname.length)}`)} />
		</Suspense>
	);
	getBoot().then(init).then(
		({ cms, router, prefetcher }) =>
			render(
				<ErrorBoundary fallback={fatal}>
					<App cms={cms} router={router} prefetcher={prefetcher} />
				</ErrorBoundary>,
			),
		(error: unknown) => render(fatal(error)),
	);
}
