import { describe, expect, it, vi } from 'vitest';
import { config, ok } from '@/test/cms';
import { sharedRequest, takeShare, takeShareToken } from './share';

const win = (url: string) => {
	const location = new URL(url);
	const history = { state: { key: 'k' }, replaceState: vi.fn((_s: unknown, _t: string, to: string) => Object.assign(location, { href: new URL(to, location).href })) };
	return { location, history } as unknown as Window & { history: { replaceState: ReturnType<typeof vi.fn> } };
};

describe('share links', () => {
	it('take the token out of the address (history mode), keeping the rest', () => {
		const w = win('https://site.example/en/draft?share=abc%2B1&x=1#top');
		expect(takeShareToken(w, false)).toBe('abc+1');
		expect(w.history.replaceState).toHaveBeenCalledWith({ key: 'k' }, '', 'https://site.example/en/draft?x=1#top');
		const alone = win('https://site.example/en/draft?share=t');
		takeShareToken(alone, false);
		expect(alone.history.replaceState).toHaveBeenCalledWith({ key: 'k' }, '', 'https://site.example/en/draft');
	});
	it('take a #share= fragment out of the address (history mode), keeping another fragment', () => {
		const w = win('https://site.example/en/draft#share=f%2B2');
		expect(takeShareToken(w, false)).toBe('f+2');
		expect(w.history.replaceState).toHaveBeenCalledWith({ key: 'k' }, '', 'https://site.example/en/draft');
		const mixed = win('https://site.example/en/draft?x=1#top&share=t');
		expect(takeShareToken(mixed, false)).toBe('t');
		expect(mixed.history.replaceState).toHaveBeenCalledWith({ key: 'k' }, '', 'https://site.example/en/draft?x=1#top');
	});
	it('take the token out of the fragment (hash mode)', () => {
		const w = win('https://site.example/#/en/draft?share=t9');
		expect(takeShareToken(w, true)).toBe('t9');
		expect(w.history.replaceState).toHaveBeenCalledWith({ key: 'k' }, '', 'https://site.example/#/en/draft');
	});
	it('leave an address without a token alone', () => {
		const w = win('https://site.example/en/post?shared=1');
		expect(takeShareToken(w, false)).toBeNull();
		expect(w.history.replaceState).not.toHaveBeenCalled();
		expect(takeShare(w, config)).toBeNull();
	});
	it('read the shared note with cms_shared, marked shared and without media', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ kind: 'entry', lang: 'en', entry: { path: '/en/draft' }, links: [] })));
		const resolve = vi.fn(async () => ok({ kind: 'not-found' }));
		const answer = await sharedRequest(config, 'tok', resolve)('/en/draft');
		expect(answer.body).toMatchObject({ kind: 'entry', shared: true, media: [] });
		expect(resolve).not.toHaveBeenCalled();
		const [url, init] = fetchSpy.mock.calls[0] ?? [];
		expect(String(url)).toBe('https://cms.example/rest/v1/rpc/cms_shared');
		expect(JSON.parse(String(init?.body))).toEqual({ p_token: 'tok', p_path: '/en/draft' });
		fetchSpy.mockRestore();
	});
	it('read every other address with cms_resolve (another note of the share, an expired token)', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ kind: 'entry', entry: { path: '/en/draft' } }))).mockResolvedValueOnce(new Response(JSON.stringify({ kind: 'not-found' })));
		const resolve = vi.fn(async () => ok({ kind: 'listing' }));
		const request = sharedRequest(config, 'tok', resolve);
		expect((await request('/en/journal')).body).toEqual({ kind: 'listing' });
		expect((await request('/en/draft')).body).toEqual({ kind: 'listing' });
		expect(resolve).toHaveBeenCalledTimes(2);
		fetchSpy.mockRestore();
	});
});
