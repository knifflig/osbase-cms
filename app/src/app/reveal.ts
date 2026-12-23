// The waiting state of a published page (app/src/export). A published page carries a snapshot of the
// page as it was at publish time, for readers without JavaScript; a reader with JavaScript must never see
// it, because the content has usually changed since (editors write in Obsidian and watch the site). The
// page's own inline script (src/export/files.ts, waitScript) hides it before the first paint; the app
// renders the current page into a hidden container in front of it (src/main.tsx) and, once the page has
// settled, takes the snapshot away and shows its own render in one frame. What appears is always the
// current content, in place. Only when the CMS does not answer (the inline script, or WAIT_MS here) does
// the snapshot show, with a warning, as the best there is; the app's render takes its place when it has
// settled after all.
// Own code: React has no "every Suspense boundary has resolved" signal for a client render (hydration
// would show the snapshot first and correct it, the visible change this avoids), so "settled" is read
// from what the app already has: the page's view committed, no read of src/views/data.ts on its way, the
// signer idle, and no skeleton or image placeholder in the render.
import type { Location, Router } from '@/router/router';

/** How long the app waits for its page to settle before it shows the snapshot meanwhile. */
export const WAIT_MS = 3000;
/** How long it asks "settled?" (once a frame) before it gives up. */
const GIVE_UP_MS = 10_000;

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

/** Settles once the render has nothing more on its way: no read, no file to sign, no placeholder. */
export async function settled(win: Window, app: Element, { reading, signing }: Settled): Promise<boolean> {
	const until = win.performance.now() + GIVE_UP_MS;
	while (win.performance.now() < until) {
		// a frame lets React commit what a settled read or a signed file started
		await frame(win);
		if (!reading() && !signing() && !app.querySelector('[data-skeleton],[data-media-pending]')) return true;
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
 * Runs the waiting state: shows the snapshot after WAIT_MS without a settled page, and swaps in the app's
 * render once the first page has settled. `shown` settles when the first page's view has committed.
 */
export async function waitForPage(win: Window, snapshot: HTMLElement, app: HTMLElement, router: Router, shown: Promise<void>, signing: () => boolean): Promise<void> {
	const late = win.setTimeout(() => showSnapshot(win, `the page did not settle within ${WAIT_MS / 1000} s`), WAIT_MS);
	await shown;
	const { reading } = await import('@/views/data');
	const done = await settled(win, app, { reading, signing });
	win.clearTimeout(late);
	if (!done) {
		showSnapshot(win, 'the page did not settle');
		return;
	}
	swap(win, snapshot, app, router.location());
}
