import { describe, expect, it } from 'vitest';
import { cmsFetch, config, configFile, json } from '@/test/cms';
import { API_2, API_3 } from '@/cms/naming';
import { readConfig, start } from './launch';
import { configFromHash, fromBase64Url, trustsFragment } from './start';

const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fakeWindow(href: string, fetchFn?: typeof fetch) {
	window.history.replaceState(null, '', href);
	return { win: window, fetchFn };
}

describe('the config in the fragment', () => {
	it('decodes base64url UTF-8 JSON', () => {
		expect(fromBase64Url(encode({ vaultId: 'café' }))).toBe('{"vaultId":"café"}');
	});
	it('finds #cms= and keeps the rest of the fragment', () => {
		expect(configFromHash(`#cms=${encode(config)}`)).toEqual({ config, hash: '' });
		expect(configFromHash(`#top&cms=${encode(config)}`)).toEqual({ config, hash: '#top' });
		expect(configFromHash('#top')).toBeNull();
	});
	it('is removed from the address bar and kept in memory only', async () => {
		const { win } = fakeWindow(`/en/journal#cms=${encode({ ...config, preview: true })}`);
		await expect(readConfig(win)).resolves.toEqual({ ...config, preview: true });
		expect(win.location.hash).toBe('');
		expect(win.location.pathname).toBe('/en/journal');
	});
	it('is ignored (and removed) on any host but this device, where config.json is read instead', async () => {
		const { fetch, calls } = cmsFetch();
		const replaced: string[] = [];
		const win = {
			location: new URL(`https://site.example/en#top&cms=${encode({ ...config, supabaseUrl: 'https://evil.example' })}`),
			history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => replaced.push(url) },
			document: { baseURI: 'https://site.example/' },
		} as unknown as Window;
		await expect(readConfig(win, fetch)).resolves.toEqual(configFile);
		expect(calls[0]?.url).toBe('https://site.example/config.json');
		expect(replaced).toEqual(['https://site.example/en#top']);
	});
	it('is read on 127.0.0.1 (the preview), not on another address of that form', async () => {
		const at = (host: string) =>
			({
				location: new URL(`${host}/en#cms=${encode(config)}`),
				history: { state: null, replaceState: () => undefined },
				document: { baseURI: `${host}/` },
			}) as unknown as Window;
		await expect(readConfig(at('http://127.0.0.1:8123'), () => Promise.reject(new Error('no fetch')))).resolves.toEqual(config);
		await expect(readConfig(at('http://127.0.0.1.evil.example'), () => Promise.reject(new Error('no fetch')))).rejects.toThrow('no fetch');
	});
	it('is read in blob: and about: documents (the preview on iOS), keeping the hash route', async () => {
		for (const href of ['blob:capacitor://localhost/6f1c2d3e-0000-4000-8000-000000000000', 'about:srcdoc', 'about:blank']) {
			const replaced: string[] = [];
			const loc = new URL(`${href}#/en/journal?x=1&cms=${encode(config)}`);
			const win = {
				location: loc,
				history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => replaced.push(url) },
				document: { baseURI: 'capacitor://localhost/_capacitor_file_/vault/app/' },
			} as unknown as Window;
			await expect(readConfig(win, () => Promise.reject(new Error('no fetch')))).resolves.toEqual(config);
			expect(replaced).toEqual([`${href}#/en/journal?x=1`]);
		}
	});
	it('trusts the fragment only on this device and in blob:/about: documents', () => {
		const at = (href: string) => trustsFragment(new URL(href));
		expect(at('http://127.0.0.1:8123/')).toBe(true);
		expect(at('http://localhost:5173/')).toBe(true);
		expect(at('blob:http://127.0.0.1:8123/abc')).toBe(true);
		expect(at('about:srcdoc')).toBe(true);
		// every about: document: it has the origin of the page that made it, never this site's by a link
		expect(at('about:blank')).toBe(true);
		expect(at('https://site.example/')).toBe(false);
		expect(at('http://127.0.0.1.evil.example/')).toBe(false);
		expect(at('http://evil.example/127.0.0.1')).toBe(false);
		expect(at('file:///index.html')).toBe(false);
	});
	it('keeps the route before &cms= (the plugin sends #/<path>&cms=…)', () => {
		expect(configFromHash(`#/en/journal/post&cms=${encode(config)}`)).toEqual({ config, hash: '#/en/journal/post' });
		expect(configFromHash(`#/en/post?share=t&cms=${encode(config)}`)).toEqual({ config, hash: '#/en/post?share=t' });
	});
	it('falls back to config.json on 127.0.0.1 when the fragment has none (a sign-in coming back)', async () => {
		const { fetch, calls } = cmsFetch();
		const win = {
			location: new URL('http://127.0.0.1:8123/?code=c#/en/members'),
			history: { state: null, replaceState: () => undefined },
			document: { baseURI: 'http://127.0.0.1:8123/' },
		} as unknown as Window;
		await expect(readConfig(win, fetch)).resolves.toEqual(configFile);
		expect(calls[0]?.url).toBe('http://127.0.0.1:8123/config.json');
	});
	it('else comes from config.json next to index.html', async () => {
		const { fetch, calls } = cmsFetch();
		const { win } = fakeWindow('/en/journal');
		await expect(readConfig(win, fetch)).resolves.toEqual(configFile);
		expect(calls[0]?.url).toBe(new URL('config.json', document.baseURI).href);
	});
});

describe('start', () => {
	it('asks cms_api_version first, then starts cms_shell and cms_resolve together, before either answers, and puts the theme in', async () => {
		const pending: string[] = [];
		let release: () => void = () => undefined;
		const gate = new Promise<void>((r) => (release = r));
		const { fetch, calls } = cmsFetch([
			async (url) => {
				if (url.pathname.includes('/rpc/') && !url.pathname.endsWith('/cms_api_version')) {
					pending.push(url.pathname.split('/').pop() ?? '');
					await gate;
				}
				return undefined;
			},
		]);
		const { win } = fakeWindow('/en/journal/sourdough-course/mix-the-dough/');
		const boot = start(win, fetch);
		await expect(boot.config).resolves.toEqual(configFile);
		await expect(boot.naming).resolves.toBe(API_2);
		await new Promise((r) => setTimeout(r, 0));
		expect(pending.sort()).toEqual(['cms_resolve', 'cms_shell']);
		expect(calls.filter((c) => c.url.includes('/rpc/')).map((c) => new URL(c.url).pathname.split('/').pop())[0]).toBe('cms_api_version');
		expect(boot.path).toBe('/en/journal/sourdough-course/mix-the-dough');
		release();
		const [shell, resolve] = await Promise.all([boot.shell, boot.resolve]);
		expect(shell.status).toBe(200);
		expect((resolve.body as { kind: string }).kind).toBe('entry');
		await new Promise((r) => setTimeout(r, 0));
		expect(document.getElementById('cms-theme')?.textContent).toBe(':root{--signal:red}');
		expect(document.querySelector('link[rel=preconnect]')?.getAttribute('href')).toBe('https://cms.example');
	});
	it('names the vault id as API 2.5 does (p_site), or as 3.0 does (p_vault_id)', async () => {
		for (const [version, naming, arg] of [['2.5', API_2, 'p_site'], ['3.0', API_3, 'p_vault_id']] as const) {
			const { fetch, calls } = cmsFetch([(url) => (url.pathname.endsWith('/rpc/cms_api_version') ? json(version) : undefined)]);
			const { win } = fakeWindow('/en/journal');
			const boot = start(win, fetch);
			await Promise.all([boot.shell, boot.resolve]);
			await expect(boot.naming).resolves.toBe(naming);
			const body = (name: string) => calls.find((c) => c.url.endsWith(`/rpc/${name}`))?.body;
			expect(body('cms_shell')).toEqual({ [arg]: 'crumb' });
			expect(body('cms_resolve')).toEqual({ [arg]: 'crumb', p_path: '/en/journal' });
		}
	});
	it('answers status 0 when the config cannot be read, without an unhandled rejection', async () => {
		const { win } = fakeWindow('/en');
		const boot = start(win, (async () => new Response('', { status: 404 })) as typeof fetch);
		await expect(boot.config).rejects.toThrow('config.json: HTTP 404');
		expect((await boot.shell).status).toBe(0);
		expect((await boot.resolve).status).toBe(0);
	});
});
