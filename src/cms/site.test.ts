import { describe, expect, it } from 'vitest';
import { crumbShell } from '@/test/cms';
import { currentSection, FOOTER_MENU, HEADER_MENU, menuTree, signInInMenus } from './menu';
import { homePath, homeRedirect, langOf, mainSite } from './site';

const shell = crumbShell();

describe('languages', () => {
	it('finds the language of an address by its prefix, else the main language', () => {
		expect(mainSite(shell)?.lang).toBe('en');
		expect(langOf(shell, '/de/journal')).toBe('de');
		expect(langOf(shell, '/en')).toBe('en');
		expect(langOf(shell, '/xx/y')).toBe('en');
		expect(homePath(shell, 'de')).toBe('/de');
	});
	it('sends the root to the main home and a prefix without a home of its own to the borrowed one', () => {
		expect(homeRedirect(shell, '/')).toBe('/en');
		expect(homeRedirect(shell, '/en/journal')).toBeNull();
		const borrowed = crumbShell({ sites: shell.sites.map((s) => (s.lang === 'de' ? { ...s, home_path: '/en' } : s)) });
		expect(homeRedirect(borrowed, '/de')).toBe('/en');
	});
});

describe('menus', () => {
	const href = (path: string) => `/base${path}`;
	it('build one menu of one language as a tree', () => {
		const header = menuTree(shell.menus, 'en', HEADER_MENU, href);
		expect(header.map((i) => i.label)).toEqual(['About us', 'Baking guide', 'Journal', 'Recipes']);
		expect(header[1]?.children.map((i) => i.label)).toEqual(['Tools', 'Flours', 'Ovens']);
		expect(header[0]?.href).toBe('/base/en/about');
		expect(menuTree(shell.menus, 'en', FOOTER_MENU, href)).toHaveLength(3);
	});
	it('mark the section a page is in', () => {
		const header = menuTree(shell.menus, 'en', HEADER_MENU, href);
		expect(currentSection(header, '/en/baking-guide/flours')).toBe(1);
		expect(currentSection(header, '/en/journal/sourdough-course/mix-the-dough')).toBe(2);
		expect(currentSection(header, '/en')).toBe(-1);
	});
	it('give the Sign in row (API 2.5) its place as an item of kind sign-in, only when asked', () => {
		const rows = [
			{ lang: 'en', menu: 'header', position: 1, depth: 0, parent: null, label: 'Shop', path: null, url: 'https://shop.example', target_lang: null, kind: null },
			{ lang: 'en', menu: 'header', position: 2, depth: 0, parent: null, label: null, path: null, url: null, target_lang: null, kind: 'sign-in' },
			{ lang: 'en', menu: 'header', position: 3, depth: 0, parent: null, label: 'About', path: '/en/about', url: null, target_lang: 'en', kind: null },
		];
		expect(menuTree(rows, 'en', 'header', href, true).map((i) => i.kind ?? i.label)).toEqual(['Shop', 'sign-in', 'About']);
		expect(menuTree(rows, 'en', 'header', href).map((i) => i.kind ?? i.label)).toEqual(['Shop', 'About']);
	});
	it('know from the API version whether the menus place the sign-in button', () => {
		expect(signInInMenus({ api_version: '2.4' })).toBe(false);
		expect(signInInMenus({ api_version: '2.2' })).toBe(false);
		expect(signInInMenus({ api_version: '2.5' })).toBe(true);
		expect(signInInMenus({ api_version: '2.10' })).toBe(true);
		expect(signInInMenus({ api_version: '3.0' })).toBe(true);
	});
	it('take a URL item as external and skip items without a target', () => {
		const rows = [
			{ lang: 'en', menu: 'header', position: 1, depth: 0, parent: null, label: 'Shop', path: null, url: 'https://shop.example', target_lang: null },
			{ lang: 'en', menu: 'header', position: 2, depth: 0, parent: null, label: 'Nothing', path: null, url: null, target_lang: null },
		];
		expect(menuTree(rows, 'en', 'header', href)).toEqual([{ label: 'Shop', href: 'https://shop.example', path: null, external: true, hrefLang: undefined, children: [] }]);
	});
});
