/**
 * Control keys of the settings tab are paths into the settings, e.g. `content.bases.0.route`. Pure,
 * so the unit tests check them.
 */
import { homeFolder } from '../../core/location/folders';
import type { CmsSettings } from '../../core/settings/types';

export type Path = Array<string | number>;

export function parse(key: string): Path {
	return key.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

/** The value at a key, or undefined if the path leads nowhere. */
export function getAt(root: unknown, key: string): unknown {
	let node: unknown = root;
	for (const part of parse(key)) {
		if (typeof node !== 'object' || node === null) return undefined;
		node = (node as Record<string | number, unknown>)[part];
	}
	return node;
}

/** The object holding a key's value and the key's last part, or null if the path leads nowhere. */
export function parentOf(root: unknown, key: string): { target: Record<string | number, unknown>; last: string | number } | null {
	const path = parse(key);
	const last = path[path.length - 1];
	let node: unknown = root;
	for (const part of path.slice(0, -1)) {
		if (typeof node !== 'object' || node === null) return null;
		node = (node as Record<string | number, unknown>)[part];
	}
	if (typeof node !== 'object' || node === null || last === undefined) return null;
	return { target: node as Record<string | number, unknown>, last };
}

/** Sets a value without side effects; false if the path leads nowhere. */
export function setAt(root: unknown, key: string, value: unknown): boolean {
	const p = parentOf(root, key);
	if (p === null) return false;
	p.target[p.last] = value;
	return true;
}

/** Keys whose value is (part of) a folder path: changing them moves the folder. A menu's key is its folder's name. */
export function isFolderKey(key: string): boolean {
	return /^(pages|content|collections)\.(folder|attachments)$/.test(key) || /^(content\.bases|collections\.items)\.\d+\.folder$/.test(key) || /^menus\.\d+\.key$/.test(key);
}

/** The vault path a folder key stands for, with the current settings ('' if none). */
export function folderOf(s: CmsSettings, key: string): string {
	const menu = /^menus\.(\d+)\.key$/.exec(key);
	if (menu !== null) {
		const k = s.menus[Number(menu[1])]?.key ?? '';
		return k === '' ? '' : [s.pages.folder, k].filter((p) => p !== '').join('/');
	}
	const m = /^(content\.bases|collections\.items)\.(\d+)\.folder$/.exec(key);
	if (m !== null) {
		const i = Number(m[2]);
		const name = m[1] === 'content.bases' ? s.content.bases[i]?.name : s.collections.items[i]?.name;
		return (name === undefined ? null : homeFolder(s, m[1] === 'content.bases' ? 'content' : 'collection', name)) ?? '';
	}
	const [area, field] = key.split('.') as ['pages' | 'content' | 'collections', 'folder' | 'attachments'];
	const a = s[area];
	// an empty attachments folder means none, not the area folder: nothing to move to
	if (field === 'attachments') return a.attachments === '' ? '' : [a.folder, a.attachments].filter((p) => p !== '').join('/');
	return a.folder;
}

/** Listing names follow a language whose code changed. */
export function renameLanguage(s: CmsSettings, from: string, to: string): void {
	if (from === to) return;
	for (const item of [...s.content.bases, ...s.collections.items]) {
		const n = item.names[from];
		if (n === undefined) continue;
		delete item.names[from];
		item.names[to] = n;
	}
}

/** Properties of pages and content bases follow a renamed collection. */
export function renameCollection(s: CmsSettings, from: string, to: string): void {
	for (const p of [...s.pages.properties, ...s.content.bases.flatMap((b) => b.properties)]) {
		if (p.collection === from) p.collection = to;
	}
}
