/**
 * The settings tab, built with Obsidian 1.13's declarative settings (`getSettingDefinitions`): every
 * value is a control, so the settings search finds it, and every list entry (content base,
 * collection, property, menu, menu item, language) is edited on its own sub-page, as Pretty
 * Properties does. Checked and not used: a hand-built `display()` (no search, no mobile pages) and
 * modals per entry (not found by search).
 *
 * Control keys are paths into the settings (./keys.ts). Changes are saved at once. A changed folder is
 * moved when typing stops, so notes go along and Obsidian updates the links to them. Each page is
 * built in its own file; this class holds the state and the helpers they share.
 */
import { type App, debounce, PluginSettingTab, type SettingDefinitionItem } from 'obsidian';
import { moveFolder } from '../../adapters/vault';
import { DefaultLockedError, FeaturePluginError } from '../../core/errors';
import { FEATURES, featureById, isLockedFeature, isOptionalFeature, type OptionalFeatureId } from '../../core/features';
import { folderNotesMismatch, pluginState } from '../../adapters/internals';
import { getJumpStatus, JUMP_ID } from '../../adapters/jump';
import { dashboardNeedsRepair } from '../../features/dashboard/commands';
import { cleanFolder } from '../../core/location/paths';
import { CURRENT_LOOK, THEME_PRESET_PREFIX, themePreset } from '../../core/settings/obsidian-theme';
import { THEME_COLORS, type ThemeColor } from '../../core/settings/theme';
import { currentLook, currentThemeName, type InstalledTheme, installedThemes } from '../../adapters/themes';
import type { ListName } from '../../core/settings/types';
import { logger } from '../../log/logger';
import { versionText } from '../../core/version';
import { PLUGIN_COMMIT } from '../../features/website/build-info';
import type OsbaseCmsPlugin from '../../main';
import { runAction } from '../action';
import { confirmAction } from '../modals/confirm';
import { collectionsPage } from './collections';
import { contentPage } from './content';
import { featuresPage, missingRequired } from './features';
import { folderOf, getAt, isFolderKey, parentOf, renameCollection, renameLanguage, setAt } from './keys';
import { loggingPage } from './logging';
import { pagesPage } from './pages';
import { publishingPage } from './publishing';
import { capital } from './shared';
import { colorChoice, colorValue } from './swatches';
import { CSS_FROM_FILE_KEY } from './theme';
import { sitePage } from './site';
import { syncPage } from './vault';

const log = logger('settings');

/** The colour token of a colour dropdown's key (theme.colorChoice.<token>); null for any other key. */
function colorToken(key: string): ThemeColor | null {
	const m = /^theme\.colorChoice\.(\w+)$/.exec(key);
	return m !== null && (THEME_COLORS as readonly string[]).includes(m[1]!) ? (m[1] as ThemeColor) : null;
}

/** Settings that are a number or null (Default), shown in dropdowns of strings. */
const NUMBER_KEYS = /^theme\.(typeScale\.base|typeScale\.ratio|measure)$/;

/**
 * The unit a number setting's dropdown option carries: px and ch keep the options' order (keys that
 * are whole numbers would come before Default's '' in an object).
 */
export function numberUnit(key: string): string {
	return key === 'theme.typeScale.base' ? 'px' : key === 'theme.measure' ? 'ch' : '';
}

/** How often the tab looks whether a complementary plugin was installed, turned on or off. */
export const PLUGIN_POLL_MS = 1000;

export class OsbaseCmsSettingTab extends PluginSettingTab {
	plugin: OsbaseCmsPlugin;
	/** Folder moves waiting for typing to stop: control key → the folder's path and the setting's value before the edit. */
	private moves = new Map<string, { from: string; value: unknown }>();
	private flushMoves = debounce(() => void this.applyMoves(), 1200, true);
	/** Colour tokens set to Custom in this session: they show the colour code even when it is a named colour's. */
	private customColors = new Set<ThemeColor>();
	/** The custom app was checked since the settings opened (checkCustomAppOnOpen). */
	private customAppChecked = false;
	/** A typed repository is checked once typing stops (through runAction, as every check). */
	private checkSoon = debounce(() => void this.checkCustomApp(), 1200, true);
	/** A typed repository waits for typing to stop: its state is not known yet. */
	customAppPending = false;
	/** The installed Obsidian themes, read once the settings are first drawn (null: not read yet). */
	private themes: InstalledTheme[] | null = null;
	/** The theme Obsidian uses now (appearance.json), '' for its own. */
	private themeInUse = '';
	private themesLoading = false;

	constructor(app: App, plugin: OsbaseCmsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		this.icon = 'database';
		this.pluginsSeen = this.pluginSignature();
	}

	/** The plugin states the definitions were made with (see refreshPlugins). */
	private pluginsSeen = '';

	private pluginSignature(): string {
		const ids = [...new Set([JUMP_ID, ...FEATURES.flatMap((f) => f.complements.map((c) => c.id))])];
		const jump = getJumpStatus(this.app);
		// the local server's port too: it is chosen at the first preview, after the definitions were made
		return JSON.stringify([ids.map((id) => pluginState(this.app, id)), folderNotesMismatch(this.app), jump.vaultId, jump.syncConfig, dashboardNeedsRepair(this.plugin), this.plugin.settings.website.port]);
	}

	/**
	 * Obsidian keeps the definitions from the last update(), so the Other features page would show the plugin
	 * states of then, and Publishing the address of then: redraw once they change.
	 */
	refreshPlugins(): void {
		const now = this.pluginSignature();
		if (now === this.pluginsSeen) return;
		this.pluginsSeen = now;
		this.update();
	}

	// --- key paths --------------------------------------------------------------------------

	getControlValue(key: string): unknown {
		if (key === 'site.links') return this.plugin.settings.site.links.join('\n');
		if (key === CSS_FROM_FILE_KEY) return this.plugin.settings.theme.customCssSource === 'file';
		const token = colorToken(key);
		if (token !== null) return colorChoice(this.plugin.settings.theme.colors[token], this.customColors.has(token));
		const node = getAt(this.plugin.settings, key);
		// dropdowns and text fields hold strings
		if (/^logging\.(fileDays|tableDays)$/.test(key)) return String(typeof node === 'number' ? node : 0);
		if (/^logging\.areas\./.test(key)) return node ?? '';
		// the type scale and line length are numbers or null (Default); their dropdowns hold strings
		if (NUMBER_KEYS.test(key)) return typeof node === 'number' ? `${node}${numberUnit(key)}` : '';
		return node;
	}

	// --- presets from Obsidian themes -------------------------------------------------------

	/** The installed themes for the Preset dropdown, with the one in use; reads them once, then redraws. */
	themeNames(): { names: string[]; inUse: string } {
		if (this.themes === null && !this.themesLoading) {
			this.themesLoading = true;
			void runAction('settings', 'Read themes', async () => {
				this.themeInUse = await currentThemeName(this.app);
				this.themes = await installedThemes(this.app);
				if (this.themes.length > 0) this.update();
			}).finally(() => (this.themesLoading = false));
		}
		return { names: (this.themes ?? []).map((t) => t.name), inUse: this.themeInUse };
	}

	/**
	 * Fills the colours and fonts from an installed theme or from Obsidian's current look, and sets the
	 * preset to Default; everything can be changed after. False if `value` names no such preset.
	 */
	applyThemePreset(value: string): boolean {
		const theme = this.plugin.settings.theme;
		let vars = null;
		if (value === CURRENT_LOOK) vars = currentLook(this.containerEl.ownerDocument, this.themes?.find((t) => t.name === this.themeInUse)?.vars ?? null);
		else if (value.startsWith(THEME_PRESET_PREFIX)) vars = this.themes?.find((t) => `${THEME_PRESET_PREFIX}${t.name}` === value)?.vars ?? null;
		if (vars === null) return false;
		const p = themePreset(vars, theme.customFonts.fonts, (color) =>
			log.debug('The light and dark values of {color} are too long together; only the light one is kept.', { color, preset: value }),
		);
		theme.preset = 'default';
		theme.colors = p.colors;
		theme.fonts = p.fonts;
		this.customColors.clear();
		return true;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		await runAction('settings', 'Change setting', () => this.set(key, value));
	}

	/** Turns an optional feature on or off; false if refused (a required plugin is missing: one alert). */
	async setFeature(id: OptionalFeatureId, on: boolean): Promise<boolean> {
		const done = await runAction('settings', 'Change setting', async () => {
			await this.set(`features.${id}`, on);
			return true;
		});
		return done === true;
	}

	private async set(key: string, value: unknown): Promise<void> {
		const s = this.plugin.settings;
		const named = /^(.*\.names)\.([^.]+)\.(title|description)$/.exec(key);
		if (named !== null) {
			const names = getAt(s, named[1]!) as Record<string, ListName> | undefined;
			if (names !== undefined && names[named[2]!] === undefined) names[named[2]!] = { title: '', description: '' };
		}
		// a colour's choice has no place of its own in the settings: it writes theme.colors.<token>
		const token = colorToken(key);
		const p = parentOf(s, key);
		if (p === null && token === null) return;
		const { target, last } = p ?? { target: {}, last: '' };

		// a feature still to come can't be turned on
		if (/^features\./.test(key) && isOptionalFeature(String(last)) && isLockedFeature(String(last) as OptionalFeatureId)) return;
		if (/^features\./.test(key) && value === true) {
			// an optional feature goes on only while every plugin it requires is enabled
			const feature = featureById(String(last));
			const missing = feature === undefined ? [] : missingRequired(this, feature);
			if (feature !== undefined && missing[0] !== undefined) throw new FeaturePluginError(feature.name, missing[0].plugin.name, missing[0].installed);
		}
		if (key === 'theme.preset' && this.applyThemePreset(String(value))) {
			// filled in from a theme: done above
		} else if (NUMBER_KEYS.test(key)) {
			const n = parseFloat(String(value));
			target[last] = Number.isFinite(n) ? n : null;
		} else if (key === CSS_FROM_FILE_KEY) {
			s.theme.customCssSource = value === true ? 'file' : 'text';
		} else if (token !== null) {
			// the choice is not stored: Default and the named colours set the value, Custom keeps it
			if (value === 'custom') this.customColors.add(token);
			else this.customColors.delete(token);
			s.theme.colors[token] = colorValue(String(value), s.theme.colors[token]);
		} else if (key === 'site.links') {
			s.site.links = String(value).split('\n').map((l) => l.trim()).filter((l) => l !== '');
		} else if (isFolderKey(key)) {
			// remember where the folder was before this edit; move it once typing stops
			if (!this.moves.has(key)) this.moves.set(key, { from: folderOf(s, key), value: target[last] });
			target[last] = cleanFolder(String(value));
			this.flushMoves();
		} else if (/^collections\.items\.\d+\.name$/.test(key)) {
			const old = String(target[last]);
			target[last] = String(value).trim();
			renameCollection(s, old, String(value).trim());
		} else if (/^site\.languages\.\d+\.code$/.test(key)) {
			// stored in lower case, as normalizeSettings and the database compare codes; listing names follow
			const old = String(target[last]);
			target[last] = String(value).trim().toLowerCase();
			renameLanguage(s, old, String(target[last]));
		} else if (/^logging\.(fileDays|tableDays)$/.test(key)) {
			const n = Number(value);
			if (Number.isInteger(n) && n >= (last === 'fileDays' ? 1 : 0)) target[last] = n;
		} else if (/^logging\.areas\./.test(key)) {
			if (value === '') delete target[last];
			else target[last] = value;
		} else {
			target[last] = typeof value === 'string' && !['label', 'title', 'description', 'coverAlt', 'alt'].includes(String(last)) ? value.trim() : value;
		}
		await this.plugin.saveSettings();
		log.debug('Changed the setting {key}.', { key });
		// list labels and visible rows follow these
		if (/^site\.languages\.\d+\.name$|^logging\.debug$|^features\.|^website\.(app|useCustomApp|previews)$|^theme\.(preset|fonts\.|colorChoice\.|customCssFromFile$|customFonts\.enabled$|measure$)|^menus\.\d+\.orientation$|^menus\.\d+\.items\.\d+\.hidden$/.test(key)) this.update();
		// the globes, commands, open previews and the local server follow Previews at once
		if (key === 'website.previews') await this.plugin.places?.apply();
		// started, not awaited: the toggle does not wait for the download
		if (key === 'website.useCustomApp') void this.checkCustomApp();
		if (key === 'website.app') {
			this.customAppPending = true;
			this.checkSoon();
		}
		// the file picker writes once per choice, so the file is read at once: a debounce timer of the main
		// window can wait long while the settings window has the focus
		if (key === CSS_FROM_FILE_KEY || key === 'theme.customCssFile') await this.plugin.customCss.sync();
	}

	/** Checks the custom app again (Publishing → Custom app status), through runAction; the page follows its state. */
	async checkCustomApp(): Promise<void> {
		this.customAppChecked = true;
		this.customAppPending = false;
		await runAction('website', 'Check custom app', () => this.plugin.website.checkCustomApp(() => this.update()));
	}

	/**
	 * The custom app's check, once each time the settings open. The status row asks for it while it is
	 * drawn, so it starts on the next tick of the row's window: the check redraws the page.
	 */
	checkCustomAppOnOpen(win: Window): void {
		if (this.customAppChecked) return;
		this.customAppChecked = true;
		win.setTimeout(() => void this.checkCustomApp(), 0);
	}

	hide(): void {
		this.customAppChecked = false;
		super.hide();
	}

	/** Whether a colour token shows its colour code: Custom chosen, or a value that is no named colour. */
	isCustomColor(c: ThemeColor): boolean {
		return colorChoice(this.plugin.settings.theme.colors[c], this.customColors.has(c)) === 'custom';
	}

	private async applyMoves(): Promise<void> {
		const moves = [...this.moves];
		this.moves.clear();
		for (const [key, { from, value }] of moves) {
			const to = folderOf(this.plugin.settings, key);
			if (from === '' || to === '' || from === to) continue;
			const moved = await runAction('settings', 'Move folder', async () => {
				await moveFolder(this.app, from, to);
				return true;
			});
			// the move failed: keep the folder and the setting where they were, so its notes stay processed
			if (moved !== true) {
				setAt(this.plugin.settings, key, value);
				await runAction('settings', 'Save settings', () => this.plugin.saveSettings());
			}
		}
		this.update();
	}

	// --- shared by the pages ----------------------------------------------------------------

	/** Saves and redraws, after a list changed. */
	changed(): void {
		void runAction('settings', 'Save settings', async () => {
			await this.plugin.saveSettings();
			this.update();
		});
	}

	move<T>(list: T[], from: number, to: number): void {
		const [item] = list.splice(from, 1);
		if (item === undefined) return;
		list.splice(to, 0, item);
		this.changed();
	}

	removeAt<T>(list: T[], i: number): void {
		list.splice(i, 1);
		this.changed();
	}

	/**
	 * Back to the list after deleting the entry whose sub-page is open. The settings API has no call for
	 * this (checked 1.13–1.15 typings), so it clicks the settings modal's own back button.
	 */
	leavePage(): void {
		this.containerEl.ownerDocument.querySelector<HTMLElement>('.mod-settings .modal-setting-back-button')?.click();
	}

	/**
	 * The last row of an entry's sub-page: a Delete button, or for a default a note that it stays.
	 * Obsidian's list draws no visible delete control for page items, so every entry gets one here.
	 */
	deleteRow(what: string, isDefault: boolean, message: string, remove: () => void): SettingDefinitionItem {
		if (isDefault) return { name: 'Default', desc: `${capital(what)} is a default: it can't be deleted or renamed.` };
		return {
			name: `Delete ${what}`,
			desc: message,
			render: (setting) => {
				setting.addButton((b) =>
					b
						.setButtonText('Delete')
						.setDestructive()
						.onClick(() =>
							confirmAction(this.app, `Delete ${what}`, message, 'Delete', () => {
								remove();
								this.leavePage();
							}),
						),
				);
			},
		};
	}

	/** onDelete of a list: refuses defaults, asks before anything else. */
	listDelete(what: (i: number) => string, isDefault: (i: number) => boolean, message: (i: number) => string, remove: (i: number) => void): (i: number) => void {
		return (i) => {
			if (isDefault(i)) {
				void runAction('settings', 'Delete', () => {
					throw new DefaultLockedError(what(i));
				});
				return;
			}
			confirmAction(this.app, `Delete ${what(i)}`, message(i), 'Delete', () => remove(i));
		};
	}

	// --- definitions ------------------------------------------------------------------------

	getSettingDefinitions(): SettingDefinitionItem[] {
		const about: SettingDefinitionItem = {
			type: 'group',
			heading: 'osBase CMS',
			items: [{ name: versionText(this.plugin.manifest.version, PLUGIN_COMMIT) }],
		};
		return [about, syncPage(this), sitePage(this), pagesPage(this), contentPage(this), collectionsPage(this), featuresPage(this), publishingPage(this), loggingPage(this)];
	}
}
