/**
 * Custom CSS from a file in the vault (theme.customCssSource `file`): the plugin copies the file's
 * text into theme.customCssFileText and saves the settings, so SupaBase Jump syncs data.json and the
 * database builds the website's CSS from it (cms.theme_css cleans it, as it does the CSS written in the
 * settings, theme.customCss, which the copy never touches). The database reads only data.json, never
 * the file.
 *
 * When it copies:
 *  - at once when the user changes the source or the path (sync, from the settings tab);
 *  - on load and on the file's create, modify, rename and delete events, after CSS_DEBOUNCE_MS without
 *    another one (schedule), so a file saved while typing in it writes the settings once; these save
 *    only when the text differs from the copy, so two devices that both have the file agree at once;
 *  - never after settings changed on another device: that device copied already, and copying back
 *    would send the settings to and fro.
 * A renamed file is followed (the setting takes the new path). Only a file ending in .css of at most
 * CSS_MAX_BYTES is copied; a missing, other or larger file keeps the copy and shows a hint in the
 * settings (`problem`), logged at info, as it is no failure of the plugin. A read that ends after the
 * source or path changed, after a newer read began, or after unload writes nothing.
 * Own code: Obsidian has no file binding for plugin settings; the events are the vault's own
 * (Vault.on), the read is src/adapters/vault.ts.
 */
import { debounce, type EventRef, type TAbstractFile } from 'obsidian';
import { readTextFile } from '../../adapters/vault';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { runAction } from '../../ui/action';

const log = logger('website');

/** How long the file must stay unchanged before it is copied. */
export const CSS_DEBOUNCE_MS = 500;

/** The largest CSS file copied into the settings (they are synced and read by the database). */
export const CSS_MAX_BYTES = 256 * 1024;

/** Why the file is not copied: shown in the settings. */
export type CssFileProblem = 'missing' | 'not-css' | 'too-large';

export const CSS_FILE_PROBLEMS: Record<CssFileProblem, string> = {
	missing: 'File not found',
	'not-css': 'Not a CSS file',
	'too-large': 'File too large, at most 256 KB',
};

export class CustomCssWatcher {
	/** Why the last read copied nothing; null when it did or nothing is to be read. */
	problem: CssFileProblem | null = null;
	private refs: EventRef[] = [];
	/** The path changed since the last copy (a rename): save even if the text is the same. */
	private moved = false;
	/** Counts reads and unloads: a read whose number is no longer the last writes nothing. */
	private generation = 0;
	private stopped = false;
	/** Copies once nothing changed for CSS_DEBOUNCE_MS. */
	readonly schedule = debounce(() => void runAction('website', 'Read the custom CSS file', () => this.sync()), CSS_DEBOUNCE_MS, true);

	constructor(
		private readonly plugin: OsbaseCmsPlugin,
		/** Called when `problem` or the stored path changed, so the settings redraw. */
		private readonly changed: () => void,
	) {}

	/** The path of the file in use; null while the custom CSS is written in the settings. */
	private path(): string | null {
		const t = this.plugin.settings.theme;
		return t.customCssSource === 'file' && t.customCssFile !== '' ? t.customCssFile : null;
	}

	/** Listens to the vault and copies the file once. */
	start(): void {
		this.stopped = false;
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

	/** Stops listening; a pending or running read writes nothing. */
	stop(): void {
		for (const ref of this.refs) this.plugin.app.vault.offref(ref);
		this.refs = [];
		this.schedule.cancel();
		this.stopped = true;
		this.generation++;
	}

	/** Copies the file's text into theme.customCssFileText and saves when it changed. */
	async sync(): Promise<void> {
		const generation = ++this.generation;
		const path = this.path();
		const theme = this.plugin.settings.theme;
		let problem: CssFileProblem | null = null;
		let text: string | null = null;
		if (path !== null && !/\.css$/i.test(path)) problem = 'not-css';
		else if (path !== null) {
			const read = await readTextFile(this.plugin.app, path, CSS_MAX_BYTES);
			// the user switched to written CSS or another file, a newer read began, or the plugin unloaded
			if (this.stopped || generation !== this.generation || this.path() !== path) return;
			if (typeof read === 'string') problem = read;
			else text = read.text;
		}
		const notify = problem !== this.problem || this.moved;
		if (problem !== null && problem !== this.problem) log.info('The custom CSS file {path} is not copied: {problem}. The website keeps the CSS copied last.', { path, problem: CSS_FILE_PROBLEMS[problem] });
		this.problem = problem;
		const copy = text !== null && text !== theme.customCssFileText;
		if (text !== null && copy) {
			theme.customCssFileText = text;
			log.debug('Copied the custom CSS from {path} ({length} characters).', { path, length: text.length });
		}
		if (copy || this.moved) await this.plugin.saveSettings();
		this.moved = false;
		if (notify) this.changed();
	}
}
