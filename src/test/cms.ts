// Test helpers: the Crumb & Co snapshot (src/cms/fixtures/crumb.json) as CMS answers, and a fetch that
// answers the Data API from it.
import type { Config } from '@/boot/config';
import type { Answer } from '@/boot/start';
import type { Shell } from '@/cms/contract';
import crumb from '@/cms/fixtures/crumb.json';
import { API_2 } from '@/cms/naming';

export { crumb };

/** The config of the tests: API 2.5's names (the fixture's version), the vault id crumb. */
export const config: Config = { supabaseUrl: 'https://cms.example', key: 'sb_publishable_test', vaultId: 'crumb', naming: API_2 };
/** config.json as a host serves it: no names (they come from cms_api_version()). */
export const configFile = { supabaseUrl: config.supabaseUrl, key: config.key, vaultId: config.vaultId };

export function crumbShell(overrides: Partial<Shell> = {}): Shell {
	return { sites: crumb.cms_site, menus: crumb.cms_menus, theme_css: ':root{--signal:red}', live: true, api_version: '2.2', ...overrides } as Shell;
}

export const ok = (body: unknown, status = 200): Answer => ({ status, body });

type Route = (url: URL, init: RequestInit | undefined) => Response | undefined | Promise<Response | undefined>;

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A fetch that answers rpc/<fn> and the views from the snapshot; `routes` come first. */
export function cmsFetch(routes: Route[] = [], { shell = true } = {}) {
	const calls: { url: string; body: unknown; headers: Record<string, string> }[] = [];
	const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		calls.push({ url: url.href, body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
		for (const route of routes) {
			const answer = await route(url, init);
			if (answer) return answer;
		}
		const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
		if (url.pathname.endsWith('/rpc/cms_shell')) return shell ? json(crumbShell()) : json({ code: 'PGRST202', message: 'Could not find the function public.cms_shell(p_site)' }, 404);
		if (url.pathname.endsWith('/rpc/cms_resolve')) return json((crumb.resolve as Record<string, unknown>)[body.p_path ?? ''] ?? { kind: 'not-found' });
		if (url.pathname.endsWith('/rpc/cms_api_version')) return json(crumb.api_version);
		if (url.pathname.endsWith('/cms_site')) return json(crumb.cms_site);
		if (url.pathname.endsWith('/cms_menus')) return json(crumb.cms_menus);
		if (url.pathname.endsWith('/config.json')) return json(configFile);
		// the views' other reads (src/views/data.ts) and media signing: nothing in the snapshot
		if (/\/rest\/v1\/cms_(entries|paths|relations|media)$/.test(url.pathname)) return json([]);
		if (url.pathname.includes('/storage/v1/object/sign/')) return json([]);
		return json({ message: 'not found' }, 404);
	};
	return { fetch: fetchFn as typeof fetch, calls };
}
