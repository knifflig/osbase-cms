// The site's shell (cms_shell, API 2.2): languages, menus, theme, in one request that the boot script
// starts. Against a CMS before 2.2, which has no cms_shell (PostgREST answers 404, PGRST202), the same is
// read from cms_site, cms_menus and cms_api_version: three small requests, no theme, no live updates.
import * as z from 'zod/mini';
import type { Config } from '@/boot/config';
import type { Answer } from '@/boot/start';
import { CMS_API_MAJORS, shell as shellSchema, shellMenuItem, shellSite, type Shell } from './contract';
import { vaultArg, vaultFilter } from './naming';
import { bodyOf, CmsRequestError, rpc, select } from './rest';
import { parseAs } from './schemas';

export class ApiVersionError extends Error {
	override name = 'ApiVersionError';
	constructor(readonly version: string) {
		super(`The CMS speaks API ${version}; this website reads ${CMS_API_MAJORS.map((m) => `${m}.x`).join(', ')}`);
	}
}

/** Fails unless the CMS speaks an API major this app is written for. */
export function checkApiVersion(version: string): void {
	if (!(CMS_API_MAJORS as readonly number[]).includes(Number(version.split('.')[0]))) throw new ApiVersionError(version);
}

/** The shell from the boot script's answer (or a new request), validated and version-checked. */
export async function loadShell(config: Config, first?: Promise<Answer>): Promise<Shell> {
	const answer = await (first ?? rpc(config, 'cms_shell', vaultArg(config)));
	let value: Shell;
	try {
		value = parseAs('cms_shell', shellSchema, bodyOf('cms_shell', answer));
	} catch (error) {
		if (!(error instanceof CmsRequestError) || error.code !== 'PGRST202') throw error;
		value = await shellBefore22(config);
	}
	checkApiVersion(value.api_version);
	return { ...value, sites: [...value.sites].sort((a, b) => Number(b.main) - Number(a.main) || a.position - b.position) };
}

/** The shell of a CMS without cms_shell (API 2.1): cms_site, cms_menus and cms_api_version. */
export async function shellBefore22(config: Config): Promise<Shell> {
	const site = vaultFilter(config);
	const [sites, menus, version] = await Promise.all([
		select(config, 'cms_site', `${site}&select=*&order=position`),
		select(config, 'cms_menus', `${site}&select=*&order=lang,menu,position`),
		rpc(config, 'cms_api_version', {}),
	]);
	return {
		sites: parseAs('cms_site', z.array(shellSite), bodyOf('cms_site', sites)),
		menus: parseAs('cms_menus', z.array(shellMenuItem), bodyOf('cms_menus', menus)),
		theme_css: '',
		live: false,
		api_version: parseAs('cms_api_version', z.string(), bodyOf('cms_api_version', version)),
	};
}
