// The CMS menus (cms_menus rows, from the shell) as trees; ported from lib/cms/menu.ts.
import type { ComponentPropsWithRef, ReactNode } from 'react';
import type { Shell } from './contract';

/** The two menus every CMS site has (cms_menus.menu), in the header and the footer. */
export const HEADER_MENU = 'header';
export const FOOTER_MENU = 'footer';

type MenuRow = Shell['menus'][number];

export type Orientation = 'left' | 'middle' | 'right';

/** Where a menu's items sit on wide screens (cms_shell.menu_orientation, API 2.4): middle unless set. */
export function menuOrientation(shell: Pick<Shell, 'menu_orientation'>, menu: string): Orientation {
	const value = shell.menu_orientation?.[menu];
	return value === 'left' || value === 'right' ? value : 'middle';
}

/**
 * Whether the CMS says where the sign-in button goes: API 2.5 gives the menus' Sign in item a row of
 * kind 'sign-in' (none while it is hidden). An older CMS has no such rows; the header then keeps its own
 * button at its end.
 */
export function signInInMenus(shell: Pick<Shell, 'api_version'>): boolean {
	const [major, minor] = shell.api_version.split('.').map(Number);
	return (major ?? 0) > 2 || ((major ?? 0) === 2 && (minor ?? 0) >= 5);
}

export type MenuItem = {
	/** 'sign-in': the place of the sign-in button (no label, href or children) */
	kind?: 'sign-in';
	label: string;
	href: string;
	/** the CMS address of a site page (null for a URL elsewhere) */
	path: string | null;
	external: boolean;
	/** the target's language when it differs from the menu's */
	hrefLang?: string;
	children: MenuItem[];
};

/**
 * One menu of one language as a tree (`parent` = position of the item above), in display order. With
 * `signIn`, a row of kind 'sign-in' is an item of that kind at its place; without, it is left out.
 */
export function menuTree(rows: readonly MenuRow[], lang: string, menu: string, toHref: (path: string) => string, signIn = false): MenuItem[] {
	const byPosition = new Map<number, MenuItem>();
	const roots: MenuItem[] = [];
	for (const row of rows.filter((r) => r.lang === lang && r.menu === menu).sort((a, b) => a.position - b.position)) {
		if (row.kind === 'sign-in') {
			if (signIn && row.depth === 0) roots.push({ kind: 'sign-in', label: '', href: '', path: null, external: false, children: [] });
			continue;
		}
		const href = row.path ? toHref(row.path) : row.url;
		const label = row.label ?? row.path ?? row.url;
		if (!href || !label) continue;
		const other = row.target_lang && row.target_lang !== row.lang ? row.target_lang : undefined;
		const item: MenuItem = { label, href, path: row.path, external: !row.path, hrefLang: other, children: [] };
		byPosition.set(row.position, item);
		const parent = row.parent === null ? undefined : byPosition.get(row.parent);
		(parent ? parent.children : roots).push(item);
	}
	return roots;
}

/**
 * Draws the sign-in button at a Sign in item, with the classes of the menu's items. `props` (a ref, the
 * tab index and focus handlers) make it a member of the menu's keyboard focus group (the desktop menu's
 * arrow keys); the button spreads them.
 */
export type SignInSlot = (className: string, props?: SignInProps) => ReactNode;
export type SignInProps = ComponentPropsWithRef<'button'>;

/** A key for an item among its siblings. */
export const itemKey = (i: MenuItem): string => i.kind ?? i.href + i.label;

/** Whether `pathname` is the address `path` or one below it; a language's home (/<lang>) only itself. */
function within(path: string, pathname: string) {
	const dir = path.endsWith('/') ? path : `${path}/`;
	const here = pathname.endsWith('/') ? pathname : `${pathname}/`;
	if (dir === here) return true;
	return dir.split('/').filter(Boolean).length > 1 && here.startsWith(dir);
}

/**
 * The top-level item whose section the page is in: the one with the longest address (its own or a
 * sub-item's) that is the page or above it. -1 when the page is in no item's section.
 */
export function currentSection(items: readonly MenuItem[], pathname: string): number {
	let best = -1;
	let length = 0;
	items.forEach((item, n) => {
		for (const i of [item, ...item.children]) {
			if (i.path && i.path.length > length && within(i.path, pathname)) {
				best = n;
				length = i.path.length;
			}
		}
	});
	return best;
}
