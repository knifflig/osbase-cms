// The app's one signer (src/media/sign.ts), for the CMS client set up at boot, and the hook that gives a
// component the URL of a CMS file.
import { useEffect, useSyncExternalStore } from 'react';
import { cms } from '@/cms/client';
import { readerToken } from '@/cms/rest';
import { createSigner, type Signable, type Signer } from './sign';

let current: { signer: Signer; supabaseUrl: string } | undefined;

export function signer(): Signer {
	const { config } = cms();
	if (current?.supabaseUrl !== config.supabaseUrl) {
		current = { supabaseUrl: config.supabaseUrl, signer: createSigner({ supabaseUrl: config.supabaseUrl, key: config.key, token: () => readerToken(config) }) };
	}
	return current.signer;
}

/**
 * The URL of a CMS file: undefined while it is being signed, null when it cannot be loaded. Every
 * component that asks in one commit shares one request (effects run together, the signer batches them).
 */
export function useMediaUrl(row: Signable | undefined | null): string | null | undefined {
	const s = signer();
	const key = row?.key ?? '';
	useEffect(() => s.request([row]), [s, row]);
	return useSyncExternalStore(
		s.subscribe,
		() => (key ? s.get(key) : null),
		() => undefined,
	);
}

/** Starts signing every file of a page at once (one batch), before its images mount. */
export function useSignAll(rows: readonly (Signable | undefined | null)[]): void {
	const s = signer();
	useEffect(() => s.request(rows), [s, rows]);
}
