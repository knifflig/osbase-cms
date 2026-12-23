// The app's one signer (src/media/sign.ts), for the CMS client set up at boot; the hook that gives a
// component the URL of a CMS file; and signing a page's files as soon as its cms_resolve answer is in.
import { useEffect, useSyncExternalStore } from 'react';
import { cmsPath } from '@/boot/start';
import { cms, type Cms } from '@/cms/client';
import { readerToken } from '@/cms/rest';
import { copyOf } from './copies';
import { createSigner, type Signable, type Signer } from './sign';

let current: { signer: Signer; supabaseUrl: string } | undefined;

export function signer(): Signer {
	const { config } = cms();
	if (current?.supabaseUrl !== config.supabaseUrl) {
		current = { supabaseUrl: config.supabaseUrl, signer: createSigner({ supabaseUrl: config.supabaseUrl, key: config.key, token: () => readerToken(config), copy: copyOf }) };
	}
	return current.signer;
}

/** Forgets every signed URL, for a change of reader (sign-in, sign-out); the views sign their files again. */
export function clearSignedMedia(): void {
	current?.signer.clear();
}

/**
 * The URL of a CMS file: undefined while it is being signed, null when it cannot be loaded. Every
 * component that asks in one commit shares one request (effects run together, the signer batches them).
 * A published copy (src/media/copies.ts) is there at once, also in the publisher's render.
 */
export function useMediaUrl(row: Signable | undefined | null): string | null | undefined {
	const s = signer();
	const key = row?.key ?? '';
	useEffect(() => s.request([row]), [s, row]);
	return useSyncExternalStore(
		s.subscribe,
		() => (key ? (s.get(key) ?? s.copyOf(row)) : null),
		() => s.copyOf(row),
	);
}

/** Starts signing every file of a page at once (one batch), before its images mount. */
export function useSignAll(rows: readonly (Signable | undefined | null)[]): void {
	const s = signer();
	useEffect(() => s.request(rows), [s, rows]);
}

let watched: Cms['pages'] | undefined;

/**
 * Signs every file of the page being opened as soon as its cms_resolve answer is in, before its view
 * renders: the cover is usually the largest paint, so its URL should not wait for the view's effects.
 * Only the address in the location bar (prefetched pages are signed when they are opened). Once per
 * CMS client; nothing before the client is set up (the views' effects sign then).
 */
export function signPagesEarly(win: Window = window): void {
	let client: Cms;
	try {
		client = cms();
	} catch {
		// boot has not set the client up yet: the views sign their files when they render
		return;
	}
	if (watched === client.pages) return;
	watched = client.pages;
	const { pages, config } = client;
	const here = () => cmsPath(win.location, win.document.baseURI, config.router === 'hash');
	const sign = (path: string) => {
		const page = pages.peek(path);
		if (page?.kind === 'entry') signer().request(page.media);
	};
	pages.subscribe((path) => {
		if (path === here()) sign(path);
	});
	sign(here());
}
