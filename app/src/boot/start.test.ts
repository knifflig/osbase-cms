import { describe, expect, it, vi } from 'vitest';
import { cmsPath, injectTheme, rpc, sessionKey, storedToken } from './start';

const storage = (value: unknown) => () => ({ getItem: (key: string) => (key === 'sb-https://cms.example-auth-token' ? JSON.stringify(value) : null) });

describe('storedToken', () => {
	const now = 1_800_000_000_000;
	it('uses a stored session whose token is good for at least 30 s more', () => {
		expect(storedToken('https://cms.example', storage({ access_token: 'jwt', expires_at: now / 1000 + 60 }), now)).toBe('jwt');
	});
	it('reads anonymously when the token expires soon, is missing, or storage is blocked', () => {
		expect(storedToken('https://cms.example', storage({ access_token: 'jwt', expires_at: now / 1000 + 10 }), now)).toBeNull();
		expect(storedToken('https://cms.example', storage(null), now)).toBeNull();
		const blocked = () => {
			throw new DOMException('denied', 'SecurityError');
		};
		expect(storedToken('https://cms.example', blocked, now)).toBeNull();
	});
	it('keys the session by the full origin, so a token is sent only to the server it came from', () => {
		expect(sessionKey('https://8000--main--stack.coder.example/')).toBe('sb-https://8000--main--stack.coder.example-auth-token');
		// same first host label, another server: no token
		expect(storedToken('https://cms.evil.example', storage({ access_token: 'jwt', expires_at: now / 1000 + 60 }), now)).toBeNull();
		expect(storedToken('http://cms.example', storage({ access_token: 'jwt', expires_at: now / 1000 + 60 }), now)).toBeNull();
	});
});

describe('cmsPath', () => {
	const loc = (pathname: string, hash = '') => ({ pathname, hash });
	it('is the path below the base, decoded, without a trailing slash', () => {
		expect(cmsPath(loc('/en/journal/'), 'http://x/', false)).toBe('/en/journal');
		expect(cmsPath(loc('/site/en/caf%C3%A9'), 'http://x/site/', false)).toBe('/en/café');
		expect(cmsPath(loc('/site/'), 'http://x/site/', false)).toBe('/');
		expect(cmsPath(loc('/'), 'http://x/', false)).toBe('/');
		expect(cmsPath(loc('/site'), 'http://x/site/', false)).toBe('/');
	});
	it('reads the fragment in hash mode', () => {
		expect(cmsPath(loc('/', '#/en/post?x=1#h'), 'http://x/', true)).toBe('/en/post');
		expect(cmsPath(loc('/', ''), 'http://x/', true)).toBe('/');
		expect(cmsPath(loc('/', '#main'), 'http://x/', true)).toBe('/');
	});
	it('keeps a malformed escape as it is', () => {
		expect(cmsPath(loc('/en/%E0%A4%A'), 'http://x/', false)).toBe('/en/%E0%A4%A');
		expect(cmsPath(loc('/', '#/en/100%'), 'http://x/', true)).toBe('/en/100%');
	});
});

describe('rpc', () => {
	it('posts with the key, or the reader token as Bearer, and never rejects', async () => {
		const fetchFn = vi.fn(async () => new Response('{"kind":"not-found"}', { status: 200 }));
		const answer = await rpc({ supabaseUrl: 'https://cms.example/', key: 'k' }, 'cms_resolve', { p_path: '/x' }, 'jwt', fetchFn);
		expect(answer).toEqual({ status: 200, body: { kind: 'not-found' } });
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://cms.example/rest/v1/rpc/cms_resolve');
		expect(init.headers).toMatchObject({ apikey: 'k', Authorization: 'Bearer jwt' });
		const failed = await rpc({ supabaseUrl: 'https://cms.example', key: 'k' }, 'f', {}, null, async () => Promise.reject(new TypeError('offline')));
		expect(failed).toEqual({ status: 0, body: 'TypeError: offline' });
		const notJson = await rpc({ supabaseUrl: 'https://cms.example', key: 'k' }, 'f', {}, null, async () => new Response('<html>', { status: 502 }));
		expect(notJson).toEqual({ status: 502, body: null });
	});
});

describe('injectTheme', () => {
	it('keeps one <style id="cms-theme">, replaces its text and keeps it after the app\'s styles', () => {
		injectTheme(':root{--a:1}', document);
		document.head.append(document.createElement('link'));
		injectTheme(':root{--a:2}', document);
		expect(document.head.lastElementChild?.id).toBe('cms-theme');
		const styles = document.querySelectorAll('style#cms-theme');
		expect(styles).toHaveLength(1);
		expect(styles[0]?.textContent).toBe(':root{--a:2}');
		expect(styles[0]?.parentElement).toBe(document.head);
	});
});

describe('inDocument', () => {
	it('keeps this document and replaces only the query and the fragment', async () => {
		const { inDocument } = await import('./start');
		expect(inDocument({ href: 'about:srcdoc#/en' }, '#/de')).toBe('about:srcdoc#/de');
		expect(inDocument({ href: 'https://a.example/site/index.html?x=1#/en' }, '?y=2#/de')).toBe('https://a.example/site/index.html?y=2#/de');
	});
});
