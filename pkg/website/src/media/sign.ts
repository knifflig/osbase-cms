// Signed URLs for CMS files (own code: supabase-js's storage.from(bucket).createSignedUrls does the same
// request, but it is a 50 KB chunk the first page should not wait for; checked 2.121.0). Storage's batch
// endpoint, POST /storage/v1/object/sign/<bucket> with { expiresIn, paths }, signs every file of a page
// in one request; anon may sign the media of published content (the CMS's storage policy, verified on
// the dev stack). Signed URLs are kept in memory for this visit only (privacy: nothing is stored) and
// signed again shortly before they expire (also when only read again after expiring), and forgotten when
// the reader changes (clear()). A file in a public bucket needs no signature.
// SVG files: Storage answers them as text/plain (SupaBase Jump uploads them so), which no browser draws in
// an <img> or as a favicon. They are fetched once signed and handed out as a data: URL of type
// image/svg+xml instead (not a blob: URL: that would be a document of this site's origin if opened in a
// tab, with the SVG's scripts; a data: URL never is). Up to SVG_MAX bytes (by Content-Length before the
// body is read, then by the bytes read); larger ones keep their URL. A batch hands out its other files
// first: an SVG fills in on its own when it has been read, so a slow one never holds back a photo.
// Copies: a published site (pkg/website/src/export) carries a copy of each image its pages showed when it was
// published, next to its pages; `copy` names the copy of a file whose content has not changed since
// (src/media/copies.ts), and such a file is never signed: its address never expires (the page's own
// snapshot images load lazily inside the hidden snapshot, so the app's render is what loads the copy).
// SVGs are never copied (a copy would be a file of the site's origin): a published page signs them as
// above, and its snapshot carries them as data: URLs (scripts/publish.mjs).
import type { MediaRow } from '@/cms/schemas';
import { http } from '@/lib/http';

export type Signable = Pick<MediaRow, 'key' | 'download'> & { mime?: string | null; version?: string | null };

export const SVG_MAX = 256 * 1024;
/** Whether a file is an SVG (by its type, else its name). */
export const isSvg = (row: { key: string; mime?: string | null }) => row.mime === 'image/svg+xml' || /\.svg$/i.test(row.key);

/** An SVG file at `url` as a data: URL of type image/svg+xml; `url` itself when it cannot be read or is too large. */
export async function svgDataUrl(url: string, fetchFn: typeof fetch, max = SVG_MAX): Promise<string> {
	try {
		const response = await fetchFn(url);
		if (!response.ok) return url;
		if (Number(response.headers.get('Content-Length') ?? 0) > max) {
			void response.body?.cancel().catch(() => undefined);
			return url;
		}
		const bytes = await response.arrayBuffer();
		if (bytes.byteLength > max) return url;
		const text = new TextDecoder().decode(bytes);
		if (!/<svg[\s>]/i.test(text)) return url;
		return `data:image/svg+xml,${encodeURIComponent(text)}`;
	} catch {
		// no answer: the browser tries the URL itself
		return url;
	}
}

/** The bucket and object path of a cms_media row, from its `download` path; null when it has none. */
export function storageObject(row: Signable): { bucket: string; path: string; public: boolean } | null {
	const match = /(?:^|\/)object\/(authenticated|public|sign)\/([^/?]+)\/([^?]+)/.exec(row.download ?? '');
	if (!match?.[2] || !match[3]) return null;
	return { bucket: match[2], path: match[3], public: match[1] === 'public' };
}

type Signed = { url: string | null; until: number };

export type SignerOptions = {
	supabaseUrl: string;
	key: string;
	/** the signed-in reader's token, or null (the publishable key is used) */
	token?: () => string | null;
	fetch?: typeof fetch;
	/** seconds a signature lasts */
	expiresIn?: number;
	now?: () => number;
	/** the address of a published copy of the file, when its content is still that copy's */
	copy?: (row: Signable) => string | undefined;
};

export type Signer = ReturnType<typeof createSigner>;

export function createSigner({ supabaseUrl, key, token = () => null, fetch: fetchFn = http, expiresIn = 6 * 3600, now = Date.now, copy = () => undefined }: SignerOptions) {
	const base = supabaseUrl.replace(/\/+$/, '');
	const signed = new Map<string, Signed>();
	const queued = new Map<string, Signable>();
	const pending = new Set<string>();
	// every file asked for, to sign it again when its URL expires
	const known = new Map<string, Signable>();
	// a clear() drops the answers of requests sent before it
	let generation = 0;
	const listeners = new Set<() => void>();
	const clearListeners = new Set<() => void>();
	let scheduled = false;
	// a minute's margin, so a URL never expires between rendering and loading
	const valid = (s: Signed | undefined) => !!s && s.until - 60_000 > now();

	const notify = () => {
		for (const listener of listeners) listener();
	};

	async function signBucket(bucket: string, rows: { key: string; path: string; svg: boolean }[]): Promise<void> {
		const asked = generation;
		const until = now() + expiresIn * 1000;
		const auth = token() ?? key;
		let answer: unknown;
		try {
			const response = await fetchFn(`${base}/storage/v1/object/sign/${encodeURIComponent(bucket)}`, {
				method: 'POST',
				headers: { apikey: key, Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
				body: JSON.stringify({ expiresIn, paths: rows.map((r) => r.path) }),
			});
			answer = response.ok ? await response.json() : null;
		} catch {
			// no answer: the images show their alt text; the next page asks again
			answer = null;
		}
		if (asked !== generation) return;
		const byPath = new Map<string, string | null>();
		if (Array.isArray(answer)) {
			for (const item of answer as { path?: unknown; signedURL?: unknown }[]) {
				if (typeof item.path === 'string') byPath.set(item.path, typeof item.signedURL === 'string' ? `${base}/storage/v1${item.signedURL.startsWith('/') ? '' : '/'}${item.signedURL}` : null);
			}
		}
		const keep = (key: string, url: string | null) => {
			pending.delete(key);
			// a failure is kept for a minute only, so a later page tries again
			signed.set(key, { url, until: url ? until : now() + 61_000 });
		};
		// every file but the SVGs at once (an SVG that was not signed too); then each SVG once it is read
		const svgs: { key: string; url: string }[] = [];
		for (const row of rows) {
			const url = byPath.get(row.path) ?? null;
			if (url && row.svg) svgs.push({ key: row.key, url });
			else keep(row.key, url);
		}
		notify();
		await Promise.all(
			svgs.map(async ({ key, url }) => {
				const shown = await svgDataUrl(url, fetchFn);
				if (asked !== generation) return;
				keep(key, shown);
				notify();
			}),
		);
	}

	async function flush(): Promise<void> {
		scheduled = false;
		const publics: Promise<void>[] = [];
		const byBucket = new Map<string, { key: string; path: string; svg: boolean }[]>();
		for (const row of queued.values()) {
			const object = storageObject(row);
			if (!object) {
				signed.set(row.key, { url: null, until: Number.POSITIVE_INFINITY });
				continue;
			}
			if (object.public && !isSvg(row)) {
				signed.set(row.key, { url: `${base}/storage/v1/object/public/${object.bucket}/${object.path}`, until: Number.POSITIVE_INFINITY });
				continue;
			}
			pending.add(row.key);
			if (object.public) {
				const asked = generation;
				publics.push(
					svgDataUrl(`${base}/storage/v1/object/public/${object.bucket}/${object.path}`, fetchFn).then((url) => {
						if (asked !== generation) return;
						pending.delete(row.key);
						signed.set(row.key, { url, until: Number.POSITIVE_INFINITY });
						notify();
					}),
				);
				continue;
			}
			byBucket.set(object.bucket, [...(byBucket.get(object.bucket) ?? []), { key: row.key, path: object.path, svg: isSvg(row) }]);
		}
		queued.clear();
		notify();
		await Promise.all([...publics, ...[...byBucket].map(([bucket, rows]) => signBucket(bucket, rows))]);
		notify();
	}

	/**
	 * Asks for URLs of these files. Every request of the same task goes into one batch (one POST per
	 * bucket); files already signed, or on their way, are not asked again.
	 */
	function request(rows: readonly (Signable | undefined | null)[]): void {
		for (const row of rows) {
			if (row) known.set(row.key, row);
			if (!row || queued.has(row.key) || pending.has(row.key) || valid(signed.get(row.key))) continue;
			const copied = copy(row);
			if (copied) signed.set(row.key, { url: copied, until: Number.POSITIVE_INFINITY });
			else queued.set(row.key, row);
		}
		if (queued.size && !scheduled) {
			scheduled = true;
			queueMicrotask(() => void flush());
		}
	}

	return {
		request,
		/** The URL of a file: a string, null when it cannot be loaded, undefined while it is being signed. */
		get: (key: string): string | null | undefined => {
			// an expired URL stays until its new one arrives; a file read again after expiring or after
			// clear() is asked for here (request() skips files already on their way)
			const s = signed.get(key);
			const row = known.get(key);
			if (row && !valid(s)) request([row]);
			return s ? s.url : undefined;
		},
		/**
		 * The URL of a file only while it has more than a minute left: a string, null when it cannot be
		 * loaded, undefined while it is (being) signed again. For loading ahead (src/app/warm-images.ts),
		 * which must not fetch a URL that expires before the view would use it.
		 */
		fresh(key: string): string | null | undefined {
			const s = signed.get(key);
			if (s && valid(s)) return s.url;
			const row = known.get(key);
			if (row) request([row]);
			return undefined;
		},
		/** The published copy of a file (see `copy`), for a render before request() has run. */
		copyOf: (row: Signable | undefined | null): string | undefined => {
			return row ? copy(row) : undefined;
		},
		/** Whether no file is waiting to be signed or read (a published page waits for this before it shows). */
		idle(): boolean {
			return !queued.size && !pending.size;
		},
		/** Forgets every signed URL (the reader signed in or out): files are signed again for the new reader. */
		clear(): void {
			generation += 1;
			signed.clear();
			queued.clear();
			pending.clear();
			notify();
			for (const listener of clearListeners) listener();
		},
		/** Calls `listener` after every clear(). */
		onClear(listener: () => void): () => void {
			clearListeners.add(listener);
			return () => clearListeners.delete(listener);
		},
		subscribe: (listener: () => void): (() => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
	};
}
