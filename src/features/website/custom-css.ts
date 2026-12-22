/**
 * Custom CSS from a file in the vault (theme.customCssSource `file`): the plugin copies the file's
 * text into theme.customCss and saves the settings, so SupaBase Jump syncs data.json and the database
 * builds the website's CSS from it (cms.theme_css cleans it, as it does written CSS). The database
 * reads only data.json, never the file.
 *
 * It copies at once when the source or the path changes in the settings (sync), and on load and on
 * the file's create, modify, rename and delete events after CSS_DEBOUNCE_MS without another one
 * (schedule), so a file saved while typing in it writes the settings once. A renamed file is followed (the setting takes the new
 * path). A missing file keeps the CSS read last and shows a hint in the settings (`missing`); it is
 * logged at info, as it is no failure of the plugin. Own code: Obsidian has no file binding for plugin
 * settings; the events are the vault's own (Vault.on), the read is src/adapters/vault.ts.
 */
import { debounce, type EventRef, type TAbstractFile } from 'obsidian';
import { readTextFile } from '../../adapters/vault';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { runAction } from '../../ui/action';

const log = logger('website');

/** How long the file and the setting must stay unchanged before the CSS is copied. */
export const CSS_DEBOUNCE_MS = 500;

export class CustomCssWatcher {
	/** The last read found no file at the path: the settings show "File not found". */
	missing = false;
	private refs: EventRef[] = [];
	/** The path changed since the last copy (a rename): save even if the text is the same. */
	private moved = false;
	/** Copies once nothing changed for CSS_DEBOUNCE_MS. */
	readonly schedule = debounce(() => void runAction('website', 'Read the custom CSS file', () => this.sync()), CSS_DEBOUNCE_MS, true);

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		/** Called when `missing` or the stored path changed, so the settings redraw. */
		private readonly changed: () => void,
	) {}

	/** The path of the file in use; null while the custom CSS is written in the settings. */
	private path(): string | null {
		const t = this.plugin.settings.theme;
		return t.customCssSource === 'file' && t.customCssFile !== '' ? t.customCssFile : null;
	}

	/** Listens to the vault and copies the file once. */
	start(): void {
		const vault = this.plugin.app.vault;
		const hit = (f: TAbstractFile) => f.path === this.path();
		this.refs.push(
			vault.on('create', (f) => hit(f) && this.schedule()),
			vault.on('modify', (f) => hit(f) && this.schedule()),
			vault.on('delete', (f) => hit(f) && this.schedule()),
			vault.on('rename', (f, old) => {
				if (old === this.path()) {
					this.plugin.settings.theme.customCssFile = f.path;
					this.moved = true;
					log.info('The custom CSS file {from} became {to}; the setting follows it.', { from: old, to: f.path });
					this.schedule();
				} else if (hit(f)) {
					this.schedule();
				}
			}),
		);
		this.schedule();
	}

	/** Stops listening; a pending copy is dropped. */
	stop(): void {
		for (const ref of this.refs) this.plugin.app.vault.offref(ref);
		this.refs = [];
		this.schedule.cancel();
	}

	/** Copies the file's text into theme.customCss and saves when it changed. */
	async sync(): Promise<void> {
		const path = this.path();
		const theme = this.plugin.settings.theme;
		const text = path === null ? null : await readTextFile(this.plugin.app, path);
		const missing = path !== null && text === null;
		const notify = missing !== this.missing || this.moved;
		if (missing && !this.missing) log.info('The custom CSS file {path} was not found; the website keeps the CSS read last.', { path });
		this.missing = missing;
		const copy = text !== null && text !== theme.customCss;
		if (copy) {
			theme.customCss = text;
			log.debug('Copied the custom CSS from {path} ({length} characters).', { path, length: text.length });
		}
		if (copy || this.moved) await this.plugin.saveSettings();
		this.moved = false;
		if (notify) this.changed();
	}
}
