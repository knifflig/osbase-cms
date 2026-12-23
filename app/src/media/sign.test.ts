import { describe, expect, it, vi } from 'vitest';
import { createSigner, storageObject, SVG_MAX, svgDataUrl } from './sign';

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
	it('never signs a file that has a published copy, and is idle only once nothing waits to be signed', async () => {
		const { calls, fetch } = storage();
		const copy = (r: { key: string }) => (r.key.endsWith('a.jpg') ? 'media/abc.jpg' : undefined);
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch, copy });
		expect(signer.copyOf(row('a.jpg'))).toBe('media/abc.jpg');
		expect(signer.copyOf(null)).toBeUndefined();
		expect(signer.idle()).toBe(true);
		signer.request([row('a.jpg'), row('b.jpg')]);
		expect(signer.get('u/site/a.jpg')).toBe('media/abc.jpg');
		expect(signer.idle()).toBe(false);
		await tick();
		expect(calls[0]?.body.paths).toEqual(['u/site/b.jpg']);
		await vi.waitFor(() => expect(signer.idle()).toBe(true));
	});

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

	it('hands out the other files of a batch before a slow SVG is read', async () => {
		let release: (() => void) | undefined;
		const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			if (init?.method === 'POST') {
				const body = JSON.parse(String(init.body)) as { paths: string[] };
				return new Response(JSON.stringify(body.paths.map((path) => ({ path, error: null, signedURL: `/object/sign/b/${path}?token=t` }))));
			}
			await new Promise<void>((r) => (release = r));
			return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>');
		});
		const signer = createSigner({ supabaseUrl: 'https://cms.example', key: 'k', fetch: fetchFn as unknown as typeof fetch });
		const listener = vi.fn();
		signer.subscribe(listener);
		signer.request([{ ...row('slow.svg'), mime: 'image/svg+xml' }, row('photo.jpg')]);
		await vi.waitFor(() => expect(signer.get('u/site/photo.jpg')).toContain('photo.jpg?token=t'));
		expect(listener).toHaveBeenCalled();
		expect(signer.get('u/site/slow.svg')).toBeUndefined();
		release?.();
		await vi.waitFor(() => expect(signer.get('u/site/slow.svg')).toMatch(/^data:image\/svg\+xml,/));
	});

	it('keeps the URL of an SVG that is too large, by Content-Length before reading and by its bytes after', async () => {
		const read = vi.fn();
		const announced = { ok: true, headers: new Headers({ 'Content-Length': String(SVG_MAX + 1) }), body: null, arrayBuffer: read, text: read } as unknown as Response;
		expect(await svgDataUrl('https://cms.example/big.svg', (async () => announced) as typeof fetch)).toBe('https://cms.example/big.svg');
		expect(read).not.toHaveBeenCalled();
		// fewer characters than the limit, more bytes (é is two bytes in UTF-8)
		const wide = `<svg xmlns="http://www.w3.org/2000/svg"><text>${'é'.repeat(SVG_MAX / 2 + 1)}</text></svg>`;
		expect(wide.length).toBeLessThan(SVG_MAX);
		expect(await svgDataUrl('https://cms.example/wide.svg', (async () => new Response(wide)) as typeof fetch)).toBe('https://cms.example/wide.svg');
		expect(await svgDataUrl('https://cms.example/ok.svg', (async () => new Response('<svg viewBox="0 0 1 1"/>')) as typeof fetch)).toBe(`data:image/svg+xml,${encodeURIComponent('<svg viewBox="0 0 1 1"/>')}`);
	});
});
