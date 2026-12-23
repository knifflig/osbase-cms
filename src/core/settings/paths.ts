/**
 * Vault paths stored in the settings (home pages, favicon, logo, dark logo, cover, menu targets, custom
 * font files) follow a renamed
 * or moved note or folder, so a rename in Obsidian does not break a menu item. Wikilinks in the
 * settings are left alone: Obsidian resolves them by name. Own code: Obsidian updates links in notes,
 * not in a plugin's data.json.
 */
import { isSignIn } from './defaults';
import type { CmsSettings } from './types';

/** The new path of `value` when `from` (a file or folder) became `to`; null when it is not affected. */
function moved(value: string, from: string, to: string): string | null {
	const v = value.trim();
	if (v === from) return to;
	if (v.startsWith(`${from}/`)) return `${to}${v.slice(from.length)}`;
	return null;
}

/** Points every stored vault path at `from` (or inside it) to `to`. Returns how many changed. */
export function renameSettingPaths(s: CmsSettings, from: string, to: string): number {
	let changed = 0;
	const update = (value: string, set: (v: string) => void) => {
		const next = moved(value, from, to);
		if (next !== null && next !== value) {
			set(next);
			changed++;
		}
	};
	for (const l of s.site.languages) update(l.home, (v) => (l.home = v));
	update(s.site.favicon, (v) => (s.site.favicon = v));
	update(s.site.cover, (v) => (s.site.cover = v));
	update(s.site.logo.path, (v) => (s.site.logo.path = v));
	update(s.site.logoDark, (v) => (s.site.logoDark = v));
	for (const f of s.theme.customFonts.fonts) update(f.file, (v) => (f.file = v));
	for (const m of s.menus) {
		for (const item of m.items) {
			// the Sign in item's target is reserved, not a path: a note or folder named "@sign-in" can't be a menu target
			if (isSignIn(item)) continue;
			update(item.target, (v) => (item.target = v));
			for (const sub of item.items) update(sub.target, (v) => (sub.target = v));
		}
	}
	return changed;
}
