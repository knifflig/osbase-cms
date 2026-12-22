import { describe, expect, it, vi } from 'vitest';
import { createSigner, storageObject } from './sign';

const row = (name: string, bucket = 'vault-attachments', mode = 'authenticated') => ({ key: `u/site/${name}`, download: `storage/v1/object/${mode}/${bucket}/u/site/${name}` });

function storage() {
	const calls: { url: string; body: { expiresIn: number; paths: string[] }; auth: string | null }[] = [];
	const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const body = JSON.parse(String(init?.body)) as { expiresIn: number; paths: string[] };
		calls.push({ url: String(input), body, auth: new Headers(init?.headers).get('Authorization') });
		return new Response(
			JSON.stringify(body.paths.map((path) => (path.includes('missing') ? { path, error: 'Either the object does not exist', signedURL: null } : { path, error: null, signedURL: `/object/sign/b/${path}?token=t` }))),
			{ status: 200 },
		);
	});
	return { calls, fetch: fetchFn as unknown as typeof fetch };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('media signing', () => {
	it('reads the bucket and path from cms_media.download', () => {
		expect(storageObject(row('a.jpg'))).toEqual({ bucket: 'vault-attachments', path: 'u/site/a.jpg', public: false });
		expect(storageObject(row('a.jpg', 'pub', 'public'))?.public).toBe(true);
		expect(storageObject({ key: 'x', download: null })).toBeNull();
	});

	it('signs every file asked for in one task in one request per bucket', async () => {
		const { calls, fetch } = storage();
		const signer = createSigner({ supabaseUrl: 'https://cms.example/', key: 'k', fetch });
		const listener = vi.fn();
		signer.subscribe(listener);
		signer.request([row('a.jpg'), row('b.jpg')]);
		signer.request([row('a.jpg'), row('c.jpg'), null]);
		expect(signer.get('u/site/a.jpg')).toBeUndefined();
		await tick();
		expect(calls).toHaveLength(1);
		expect(calls[0]?.url).toBe('https://cms.example/storage/v1/object/sign/vault-attachments');
		expect(calls[0]?.body.paths).toEqual(['u/site/a.jpg', 'u/site/b.jpg', 'u/site/c.jpg']);
		expect(calls[0]?.auth).toBe('Bearer k');
		expect(signer.get('u/site/a.jpg')).toBe('https://cms.example/storage/v1/object/sign/b/u/site/a.jpg?token=t');
		expect(listener).toHaveBeenCalled();
	});

	it('keeps signed URLs for the visit and signs again shortly before they expire', async () => {
		const { calls, fetch } = storage();
		let now = 0;
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch, expiresIn: 3600, now: () => now });
		signer.request([row('a.jpg')]);
		await tick();
		signer.request([row('a.jpg')]);
		await tick();
		expect(calls).toHaveLength(1);
		now = 3600_000 - 30_000;
		signer.request([row('a.jpg')]);
		await tick();
		expect(calls).toHaveLength(2);
	});

	it('gives null for files it cannot sign, public files without a request, and the reader token', async () => {
		const { calls, fetch } = storage();
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', token: () => 'reader', fetch });
		signer.request([row('missing.jpg'), row('p.jpg', 'pub', 'public'), { key: 'nowhere', download: null }]);
		await tick();
		expect(signer.get('u/site/missing.jpg')).toBeNull();
		expect(signer.get('u/site/p.jpg')).toBe('https://cms.example/storage/v1/object/public/pub/u/site/p.jpg');
		expect(signer.get('nowhere')).toBeNull();
		expect(calls).toHaveLength(1);
		expect(calls[0]?.auth).toBe('Bearer reader');
	});

	it('gives null when storage does not answer', async () => {
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch: (async () => Promise.reject(new Error('offline'))) as typeof fetch });
		signer.request([row('a.jpg')]);
		await tick();
		await tick();
		expect(signer.get('u/site/a.jpg')).toBeNull();
	});

	it('signs again when an expired URL is read, keeping the old one until the new one arrives', async () => {
		const { calls, fetch } = storage();
		let now = 0;
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch, expiresIn: 3600, now: () => now });
		signer.request([row('a.jpg')]);
		await tick();
		now = 3600_000;
		expect(signer.get('u/site/a.jpg')).toContain('token=t');
		await tick();
		expect(calls).toHaveLength(2);
		signer.get('u/site/a.jpg');
		await tick();
		expect(calls).toHaveLength(2);
	});

	it('forgets every URL on clear(), drops answers sent before it, and signs again for the new reader', async () => {
		let reader: string | null = 'reader';
		let release: (() => void) | undefined;
		const { calls, fetch: answer } = storage();
		const slow = (async (input: RequestInfo | URL, init?: RequestInit) => {
			if (reader) await new Promise<void>((r) => (release = r));
			return answer(input, init);
		}) as typeof fetch;
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', token: () => reader, fetch: slow });
		const listener = vi.fn();
		signer.subscribe(listener);
		signer.request([row('a.jpg')]);
		await tick();
		reader = null;
		signer.clear();
		expect(listener).toHaveBeenCalled();
		release?.();
		await tick();
		expect(signer.get('u/site/a.jpg')).toBeUndefined();
		await tick();
		await tick();
		expect(calls.map((c) => c.auth)).toEqual(['Bearer reader', 'Bearer k']);
		expect(signer.get('u/site/a.jpg')).toContain('token=t');
	});

	it('fresh() gives a URL only while it has more than a minute left, and signs again meanwhile', async () => {
		const { calls, fetch } = storage();
		let now = 0;
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch, expiresIn: 3600, now: () => now });
		signer.request([row('a.jpg')]);
		await tick();
		const first = signer.fresh('u/site/a.jpg');
		expect(first).toMatch(/token=t$/);
		now = 3600_000 - 30_000;
		// get() keeps the old URL for the view; fresh() waits for the new signature
		expect(signer.get('u/site/a.jpg')).toBe(first);
		expect(signer.fresh('u/site/a.jpg')).toBeUndefined();
		await tick();
		expect(calls).toHaveLength(2);
		expect(signer.fresh('u/site/a.jpg')).toMatch(/token=t$/);
	});

	it('tells its clear() listeners', () => {
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch: storage().fetch });
		const listener = vi.fn();
		const off = signer.onClear(listener);
		signer.clear();
		expect(listener).toHaveBeenCalledTimes(1);
		off();
		signer.clear();
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('hands out an SVG, which Storage serves as text/plain, as an image/svg+xml data: URL', async () => {
		const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0h2v2z"/></svg>';
		const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (init?.method === 'POST') {
				const body = JSON.parse(String(init.body)) as { paths: string[] };
				return new Response(JSON.stringify(body.paths.map((path) => ({ path, error: null, signedURL: `/object/sign/b/${path}?token=t` }))));
			}
			if (url.includes('broken')) return new Response('nope', { status: 500 });
			return new Response(url.includes('.svg') ? svg : 'x', { headers: { 'Content-Type': 'text/plain' } });
		});
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch: fetchFn as unknown as typeof fetch });
		signer.request([{ ...row('logo.svg'), mime: 'image/svg+xml' }, row('photo.jpg'), { ...row('broken.svg'), mime: 'image/svg+xml' }, { ...row('pub.svg', 'pub', 'public'), mime: 'image/svg+xml' }]);
		await vi.waitFor(() => expect(signer.get('u/site/pub.svg')).toBeDefined());
		await vi.waitFor(() => expect(signer.get('u/site/logo.svg')).toBeDefined());
		expect(signer.get('u/site/logo.svg')).toBe(`data:image/svg+xml,${encodeURIComponent(svg)}`);
		expect(signer.get('u/site/pub.svg')).toBe(`data:image/svg+xml,${encodeURIComponent(svg)}`);
		expect(signer.get('u/site/photo.jpg')).toBe('https://cms.example/storage/v1/object/sign/b/u/site/photo.jpg?token=t');
		// an SVG that cannot be read keeps its signed URL
		expect(signer.get('u/site/broken.svg')).toBe('https://cms.example/storage/v1/object/sign/b/u/site/broken.svg?token=t');
	});
});
