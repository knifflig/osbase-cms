import { afterEach, describe, expect, it, vi } from 'vitest';
import { cmsFetch, config, crumb, crumbShell, ok } from '@/test/cms';
import { API_3 } from './naming';
import { CmsRequestError } from './rest';
import { ApiVersionError, checkApiVersion, loadShell } from './shell';

afterEach(() => vi.unstubAllGlobals());

describe('loadShell', () => {
	it('takes the boot script answer of cms_shell, main language first', async () => {
		const shell = await loadShell(config, Promise.resolve(ok(crumbShell({ sites: [...crumbShell().sites].reverse() }))));
		expect(shell.sites.map((s) => s.lang)).toEqual(['en', 'de']);
		expect(shell.theme_css).toBe(':root{--signal:red}');
	});
	it('parses the live cms_shell answer of the snapshot', async () => {
		const shell = await loadShell(config, Promise.resolve(ok(crumb.cms_shell)));
		expect(shell.sites.map((s) => s.lang)).toEqual(['en', 'de']);
		expect(shell.menus).toHaveLength(crumb.cms_menus.length);
		expect(typeof shell.theme_css).toBe('string');
	});
	it('falls back to cms_site, cms_menus and cms_api_version when the CMS has no cms_shell (API 2.1)', async () => {
		const { fetch, calls } = cmsFetch([], { shell: false });
		vi.stubGlobal('fetch', fetch);
		const shell = await loadShell(config);
		expect(shell).toMatchObject({ theme_css: '', live: false, api_version: crumb.api_version });
		expect(shell.sites).toHaveLength(2);
		expect(shell.menus.length).toBeGreaterThan(0);
		expect(calls.map((c) => new URL(c.url).pathname).sort()).toEqual(['/rest/v1/cms_menus', '/rest/v1/cms_site', '/rest/v1/rpc/cms_api_version', '/rest/v1/rpc/cms_shell']);
		expect(calls.find((c) => c.url.includes('cms_site'))?.url).toContain('site=eq.crumb');
	});
	it('does not fall back on other errors', async () => {
		await expect(loadShell(config, Promise.resolve(ok({ message: 'JWT expired' }, 401)))).rejects.toThrow(CmsRequestError);
		await expect(loadShell(config, Promise.resolve({ status: 0, body: 'TypeError: offline' }))).rejects.toThrow('no answer');
	});
	it('reads API 2 and 3, and stops on another major', async () => {
		await expect(loadShell(config, Promise.resolve(ok(crumbShell({ api_version: '4.0' }))))).rejects.toThrow(ApiVersionError);
		await expect(loadShell(config, Promise.resolve(ok(crumbShell({ api_version: '3.0' }))))).resolves.toMatchObject({ api_version: '3.0' });
		expect(() => checkApiVersion('2.9')).not.toThrow();
		expect(() => checkApiVersion('3.0')).not.toThrow();
		expect(() => checkApiVersion('1.4')).toThrow('The CMS speaks API 1.4; this website reads 2.x, 3.x');
	});
	it('names the vault id as the API of the CMS does: p_site and site for 2.x, p_vault_id and vault_id for 3.x', async () => {
		const { fetch, calls } = cmsFetch([], { shell: false });
		vi.stubGlobal('fetch', fetch);
		await loadShell(config);
		expect(calls.find((c) => c.url.endsWith('/rpc/cms_shell'))?.body).toEqual({ p_site: 'crumb' });
		expect(new URL(calls.find((c) => c.url.includes('/cms_menus'))?.url ?? '').searchParams.get('site')).toBe('eq.crumb');
		calls.length = 0;
		await loadShell({ ...config, naming: API_3 });
		expect(calls.find((c) => c.url.endsWith('/rpc/cms_shell'))?.body).toEqual({ p_vault_id: 'crumb' });
		const menus = new URL(calls.find((c) => c.url.includes('/cms_menus'))?.url ?? '');
		expect(menus.searchParams.get('vault_id')).toBe('eq.crumb');
		expect(menus.searchParams.has('site')).toBe(false);
	});
});
