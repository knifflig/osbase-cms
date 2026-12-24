import { afterEach, describe, expect, it, vi } from 'vitest';
import { http } from './http';

afterEach(() => vi.unstubAllGlobals());

describe('http', () => {
	it('is the global fetch, looked up on each call (a stub set later applies)', async () => {
		const answer = new Response('ok');
		const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(answer));
		vi.stubGlobal('fetch', fetchFn);
		const init = { method: 'POST' };
		await expect(http('https://x.example/a', init)).resolves.toBe(answer);
		expect(fetchFn).toHaveBeenCalledWith('https://x.example/a', init);
	});
});
