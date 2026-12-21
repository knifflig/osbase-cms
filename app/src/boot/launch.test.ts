import { describe, expect, it } from 'vitest';
import { cmsFetch, config } from '@/test/cms';
import { configFromHash, fromBase64Url, readConfig, start } from './launch';

const encode = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fakeWindow(href: string, fetchFn?: typeof fetch) {
	window.history.replaceState(null, '', href);
	return { win: window, fetchFn };
}

describe('the config in the fragment', () => {
	it('decodes base64url UTF-8 JSON', () => {
		expect(fromBase64Url(encode({ site: 'café' }))).toBe('{"site":"café"}');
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
	it('else comes from config.json next to index.html', async () => {
		const { fetch, calls } = cmsFetch();
		const { win } = fakeWindow('/en/journal');
		await expect(readConfig(win, fetch)).resolves.toEqual(config);
		expect(calls[0]?.url).toBe(new URL('config.json', document.baseURI).href);
	});
});

describe('start', () => {
	it('starts cms_shell and cms_resolve together, before either answers, and puts the theme in', async () => {
		const pending: string[] = [];
		let release: () => void = () => undefined;
		const gate = new Promise<void>((r) => (release = r));
		const { fetch } = cmsFetch([
			async (url) => {
				if (url.pathname.includes('/rpc/')) {
					pending.push(url.pathname.split('/').pop() ?? '');
					await gate;
				}
				return undefined;
			},
		]);
		const { win } = fakeWindow('/en/journal/sourdough-course/mix-the-dough/');
		const boot = start(win, fetch);
		await expect(boot.config).resolves.toEqual(config);
		await new Promise((r) => setTimeout(r, 0));
		expect(pending.sort()).toEqual(['cms_resolve', 'cms_shell']);
		expect(boot.path).toBe('/en/journal/sourdough-course/mix-the-dough');
		release();
		const [shell, resolve] = await Promise.all([boot.shell, boot.resolve]);
		expect(shell.status).toBe(200);
		expect((resolve.body as { kind: string }).kind).toBe('entry');
		await new Promise((r) => setTimeout(r, 0));
		expect(document.getElementById('cms-theme')?.textContent).toBe(':root{--signal:red}');
		expect(document.querySelector('link[rel=preconnect]')?.getAttribute('href')).toBe('https://cms.example');
	});
	it('answers status 0 when the config cannot be read, without an unhandled rejection', async () => {
		const { win } = fakeWindow('/en');
		const boot = start(win, (async () => new Response('', { status: 404 })) as typeof fetch);
		await expect(boot.config).rejects.toThrow('config.json: HTTP 404');
		expect((await boot.shell).status).toBe(0);
		expect((await boot.resolve).status).toBe(0);
	});
});
