// The waiting state of a published page (app/src/export). A published page carries a snapshot of the
// page as it was at publish time, for readers without JavaScript; a reader with JavaScript must never see
// it while the app can show the current page, because the content has usually changed since (editors
// write in Obsidian and watch the site). The page's own inline script (src/export/files.ts, WAIT) hides
// it before the first paint; the app renders the current page into a hidden container in front of it
// (src/main.tsx) and, once the page has settled, takes the snapshot away and shows its own render in one
// frame. What appears is the current content, in place, or the current error (a failed read, a view that
// failed: the app's message is truer than an old page).
// The deadlines: one a reader can see, WAIT_MS (3 s, counted from the start of the page load, here and in
// the inline script): without a settled page by then, the snapshot shows, with a warning, as the best
// there is; its links then go to the browser (main.tsx marks it data-router-ignore), which loads their
// own published pages, so a click never changes a hidden app. The app's render takes the snapshot's place
// as soon as it has settled after all. GIVE_UP_MS (10 s) is how long the app asks "settled?" after its
// first page has committed; then it shows its render as it is (an image still on its way fills in).
// Own code: React has no "every Suspense boundary has resolved" signal for a client render (hydration
// would show the snapshot first and correct it, the visible change this avoids), so "settled" is read
// from what the app already has: the page's view (or its message) committed, no read of
// src/views/data.ts on its way, the signer idle, and no skeleton, image placeholder or lazy chunk's mark
// (src/app/skeletons.tsx ChunkPending) in the render.
import type { Location, Router } from '@/router/router';

/** How long, from the start of the page load, the page may take to settle before the snapshot shows meanwhile. */
export const WAIT_MS = 3000;
/** How long the app asks "settled?" (once a frame) after its first page has committed, before it shows its render as it is. */
export const GIVE_UP_MS = 10_000;

declare global {
	interface Window {
		/** set by a published page's inline script: shows the snapshot (once), with the reason as a warning */
		__cmsShowSnapshot?: (reason: string) => void;
	}
}

const frame = (win: Window) => new Promise<void>((resolve) => win.requestAnimationFrame(() => resolve()));

/** Shows the snapshot instead of waiting longer (the inline script's function, else the same here). */
export function showSnapshot(win: Window, reason: string): void {
	if (win.__cmsShowSnapshot) return win.__cmsShowSnapshot(reason);
	const html = win.document.documentElement;
	if (!html.hasAttribute('data-cms-wait')) return;
	html.removeAttribute('data-cms-wait');
	// the app has no logger; a warning in the console is what a site owner can see
	// eslint-disable-next-line no-console
	console.warn(`osBase CMS: ${reason}: showing the page as published`);
}

export type Settled = {
	/** whether a read of the views is on its way (src/views/data.ts) */
	reading: () => boolean;
	/** whether the signer has files to sign (src/media/sign.ts) */
	signing: () => boolean;
};

/** Settles once the render has nothing more on its way: no read, no file to sign, no placeholder; false after GIVE_UP_MS. */
export async function settled(win: Window, app: Element, { reading, signing }: Settled): Promise<boolean> {
	const until = win.performance.now() + GIVE_UP_MS;
	while (win.performance.now() < until) {
		// a frame lets React commit what a settled read or a signed file started
		await frame(win);
		if (!reading() && !signing() && !app.querySelector('[data-skeleton],[data-media-pending],[data-chunk-pending]')) return true;
	}
	return false;
}

/** Puts the app's render where the snapshot was, in one frame, and goes to the address's anchor. */
export function swap(win: Window, snapshot: HTMLElement, app: HTMLElement, location: Location | null): void {
	snapshot.remove();
	app.removeAttribute('style');
	app.id = 'root';
	win.document.documentElement.removeAttribute('data-cms-wait');
	const target = location?.anchor ? win.document.getElementById(location.anchor) : null;
	target?.scrollIntoView();
}

/**
 * Runs the waiting state: shows the snapshot when the page has not settled WAIT_MS after the page load
 * began, and swaps in the app's render once the first page has settled, or after GIVE_UP_MS as it is.
 * `shown` settles when the first page's view, or the message in its place, has committed.
 */
export async function waitForPage(win: Window, snapshot: HTMLElement, app: HTMLElement, router: Router, shown: Promise<void>, signing: () => boolean): Promise<void> {
	const late = win.setTimeout(() => showSnapshot(win, `the page did not settle within ${WAIT_MS / 1000} s`), Math.max(0, WAIT_MS - win.performance.now()));
	await shown;
	// the views' reads (in the chunk the first page's view has loaded already; a message may come without)
	const reading = await import('@/views/data').then(
		(m) => m.reading,
		() => () => false,
	);
	const done = await settled(win, app, { reading, signing });
	win.clearTimeout(late);
	if (!done) {
		// eslint-disable-next-line no-console
		console.warn(`osBase CMS: the page did not settle within ${GIVE_UP_MS / 1000} s: showing it as it is`);
	}
	swap(win, snapshot, app, router.location());
}
