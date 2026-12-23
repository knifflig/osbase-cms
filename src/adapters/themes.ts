/**
 * The installed Obsidian themes and the fonts of the theme settings, as files and live values.
 *
 * - Themes: `<config folder>/themes/<name>/theme.css` and the current one in `appearance.json`
 *   (`cssTheme`), read through the vault adapter (the config folder is not in the vault's index).
 *   The parsing and mapping are pure (src/core/settings/obsidian-theme.ts).
 * - Obsidian's current look: the values the running app computes for the mode in use, and for the
 *   other mode the theme in use's theme.css (an element with that mode's class only as a fallback).
 * - Fonts: a font file chosen from disk is copied into the vault; a custom font is loaded into this
 *   window (the FontFace API) so the font picker can show it.
 *
 * Own code, checked first: Obsidian's API has no list of themes (only `app.customCss`, unofficial, with
 * the theme names but not their CSS), so the files are read the way Obsidian stores them.
 */
import { type App, normalizePath, TFile } from 'obsidian';
import { FontImportError } from '../core/errors';
import { parseThemeCss, resolveVar, THEME_VARIABLES, type ThemeVariables } from '../core/settings/obsidian-theme';
import { type CustomFont, FONT_FORMATS } from '../core/settings/theme';
import { logger } from '../log/logger';
import { availablePath, ensureFolder } from './vault';

const log = logger('settings');

/** A theme.css larger than this is not read (the settings would wait on it). */
export const MAX_THEME_BYTES = 2 * 1024 * 1024;

/** An installed theme: its folder's name and its variables. */
export interface InstalledTheme {
	name: string;
	vars: ThemeVariables;
}

/** The themes in the config folder's themes folder, by name; a theme that can't be read is left out (logged). */
export async function installedThemes(app: App): Promise<InstalledTheme[]> {
	const adapter = app.vault.adapter;
	const root = normalizePath(`${app.vault.configDir}/themes`);
	if (!(await adapter.exists(root))) return [];
	const { folders } = await adapter.list(root);
	const themes: InstalledTheme[] = [];
	for (const folder of folders) {
		const css = `${folder}/theme.css`;
		const name = folder.split('/').pop() ?? folder;
		try {
			if (!(await adapter.exists(css))) continue;
			const size = (await adapter.stat(css))?.size ?? 0;
			if (size > MAX_THEME_BYTES) {
				log.warning('The theme {name} is too large to read ({size} bytes, at most 2 MB); it is not offered as a preset.', { name, size });
				continue;
			}
			const text = await adapter.read(css);
			if (text.length > MAX_THEME_BYTES) {
				log.warning('The theme {name} is too large to read ({size} bytes, at most 2 MB); it is not offered as a preset.', { name, size: text.length });
				continue;
			}
			themes.push({ name, vars: parseThemeCss(text) });
		} catch (e) {
			log.warning('Could not read the theme {name}; it is not offered as a preset.', { name, error: String(e) });
		}
	}
	return themes.sort((a, b) => a.name.localeCompare(b.name));
}

/** The name of the theme Obsidian uses now (appearance.json's cssTheme), '' for its default theme. */
export async function currentThemeName(app: App): Promise<string> {
	const path = normalizePath(`${app.vault.configDir}/appearance.json`);
	try {
		if (!(await app.vault.adapter.exists(path))) return '';
		const json: unknown = JSON.parse(await app.vault.adapter.read(path));
		const name = typeof json === 'object' && json !== null ? (json as Record<string, unknown>)['cssTheme'] : undefined;
		return typeof name === 'string' ? name : '';
	} catch (e) {
		log.warning('Could not read appearance.json.', { error: String(e) });
		return '';
	}
}

/**
 * The values of the theme variables in both modes, as Obsidian shows them now. The mode in use: the
 * live values of the body. The other mode: the values the theme in use (`inUse`, its parsed theme.css)
 * sets for it, resolved within that theme; only where it sets none that resolves, an invisible element
 * with the class theme-light or theme-dark. That element inherits from the body what its class does not
 * set (a variable of `body.theme-dark` only), so a value it shares with the mode in use counts as not
 * known: the variable is left out of both modes, and a colour that needs it stays unset.
 */
export function currentLook(doc: Document, inUse: ThemeVariables | null = null): ThemeVariables {
	const vars: ThemeVariables = { base: {}, light: {}, dark: {} };
	const body = doc.body;
	const mode = body.hasClass('theme-dark') ? 'dark' : 'light';
	const other = mode === 'dark' ? 'light' : 'dark';
	const live = doc.defaultView?.getComputedStyle(body);
	for (const name of THEME_VARIABLES) {
		const v = live?.getPropertyValue(name).trim() ?? '';
		if (v !== '') vars[mode][name] = v;
	}
	const theme = inUse === null ? {} : { ...inUse.base, ...inUse[other] };
	const probe = body.createDiv({ cls: `theme-${other} osbase-cms-theme-probe` });
	try {
		const style = doc.defaultView?.getComputedStyle(probe);
		for (const name of THEME_VARIABLES) {
			const own = theme[name] === undefined ? null : resolveVar(theme[name], theme);
			if (own !== null && own.trim() !== '') {
				vars[other][name] = own.trim();
				continue;
			}
			const v = style?.getPropertyValue(name).trim() ?? '';
			if (v === '') continue;
			if (v === vars[mode][name]) {
				// the same only because the probe inherits it: not known for the other mode
				delete vars[mode][name];
				continue;
			}
			vars[other][name] = v;
		}
	} finally {
		probe.remove();
	}
	return vars;
}

/** The extensions a font file may have. */
export const FONT_EXTENSIONS = Object.keys(FONT_FORMATS);

export function isFontFile(f: TFile): boolean {
	return FONT_EXTENSIONS.includes(f.extension.toLowerCase());
}

/**
 * Copies a font file chosen from disk into `folder` (created if missing) under a free name; returns
 * its vault path. Refuses anything that is no .woff2, .woff, .ttf or .otf file.
 */
export async function importFont(app: App, file: File, folder: string): Promise<string> {
	const m = /^(.*)\.([^.]+)$/.exec(file.name);
	const ext = m?.[2]?.toLowerCase() ?? '';
	if (m === null || !FONT_EXTENSIONS.includes(ext)) throw new FontImportError(file.name, 'not-a-font');
	try {
		await ensureFolder(app, folder);
		const path = availablePath(app, folder, m[1]!, ext);
		await app.vault.createBinary(path, await file.arrayBuffer());
		log.info('Copied the font {name} to {path}.', { name: file.name, path });
		return path;
	} catch (e) {
		throw new FontImportError(file.name, 'write', e);
	}
}

/** Custom fonts already loaded into a window, by document and name, so each loads once. */
const loaded = new WeakMap<Document, Set<string>>();

/**
 * Loads a custom font into `doc` for the picker's sample: a vault file by its resource path, an
 * address as it is. A font that does not load keeps the sample in the inherited font (logged).
 */
export function loadCustomFont(app: App, doc: Document, font: CustomFont): void {
	const set = loaded.get(doc) ?? new Set<string>();
	loaded.set(doc, set);
	const key = `${font.name}\n${font.source}\n${font.file}\n${font.url}`;
	if (set.has(key) || typeof FontFace === 'undefined') return;
	const file = font.source === 'file' ? app.vault.getFileByPath(normalizePath(font.file)) : null;
	const src = font.source === 'file' ? (file === null ? '' : app.vault.getResourcePath(file)) : font.url;
	if (src === '') return;
	set.add(key);
	const face = new FontFace(font.name, `url("${src}")`);
	(doc.fonts as FontFaceSet & { add(f: FontFace): void }).add(face);
	face.load().catch((e: unknown) => log.debug('The font {name} did not load for its sample.', { name: font.name, error: String(e) }));
}
