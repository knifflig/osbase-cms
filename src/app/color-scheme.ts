// Light or dark: the system's side until the reader picks one with the theme toggle; the pick pins
// <html data-theme> (src/styles.css reads it) for this visit only. Nothing is stored: the privacy rule
// allows no storage for anonymous visitors, so the next visit follows the system again.
// Own code: next-themes was checked; it keeps the pick in localStorage (not allowed here) and is made for
// Next.js' server rendering, which this app does not have.
import { useSyncExternalStore } from 'react';

type Scheme = 'light' | 'dark';
const listeners = new Set<() => void>();
const query = () => window.matchMedia('(prefers-color-scheme: dark)');

function subscribe(listener: () => void) {
	listeners.add(listener);
	const media = query();
	media.addEventListener('change', listener);
	return () => {
		listeners.delete(listener);
		media.removeEventListener('change', listener);
	};
}

/** The side the page shows now. */
export function colorScheme(doc: Document = document): Scheme {
	const pinned = doc.documentElement.dataset.theme;
	if (pinned === 'light' || pinned === 'dark') return pinned;
	return query().matches ? 'dark' : 'light';
}

/** Pins a side for this visit. */
export function setColorScheme(scheme: Scheme, doc: Document = document): void {
	doc.documentElement.dataset.theme = scheme;
	for (const listener of listeners) listener();
}

export function useColorScheme(): Scheme {
	return useSyncExternalStore(subscribe, () => colorScheme(), () => 'light');
}
