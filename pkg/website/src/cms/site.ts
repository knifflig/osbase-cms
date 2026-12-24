// The site's languages (cms_site rows in the shell): which language an address is in, and its home.
import type { Shell } from './contract';

export type SiteRow = Shell['sites'][number];

/** The main language's row (the shell sorts it first). */
export function mainSite(shell: Shell): SiteRow | undefined {
	return shell.sites.find((s) => s.main) ?? shell.sites[0];
}

/** The language of an address: its prefix's (the longest matching), else the main language. */
export function langOf(shell: Shell, path: string): string {
	let best: SiteRow | undefined;
	for (const site of shell.sites) {
		const prefix = site.prefix.replace(/\/+$/, '');
		const matches = prefix === '' || path === prefix || path.startsWith(`${prefix}/`);
		if (matches && (!best || prefix.length > best.prefix.replace(/\/+$/, '').length)) best = site;
	}
	return (best ?? mainSite(shell))?.lang ?? 'en';
}

/** The cms_site row of a language (the main language's when the language is unknown). */
export function siteFor(shell: Shell, lang: string): SiteRow | undefined {
	return shell.sites.find((s) => s.lang === lang) ?? mainSite(shell);
}

/** Whether pages show their title block (cms_site.show_titles; absent in a CMS before API 2.4: yes). */
export function showsTitles(shell: Shell, lang: string): boolean {
	return siteFor(shell, lang)?.show_titles !== false;
}

/** A language's home address: its own home page, else the main language's (cms_site.home_path). */
export function homePath(shell: Shell, lang: string): string {
	const site = siteFor(shell, lang);
	return site?.home_path ?? site?.prefix ?? `/${lang}`;
}

/**
 * Where an address without a page of its own goes before asking the CMS: the site's root to the main
 * language's home; a language's prefix without a home page to the home it borrows (the starter's
 * homeRedirects, lib/cms/queries.ts). null when the CMS should resolve the address.
 */
export function homeRedirect(shell: Shell, path: string): string | null {
	const main = mainSite(shell);
	if (path === '/' && main && main.prefix !== '' && main.prefix !== '/') return homePath(shell, main.lang);
	const site = shell.sites.find((s) => s.prefix === path);
	if (site?.home_path && site.home_path !== site.prefix) return site.home_path;
	return null;
}
