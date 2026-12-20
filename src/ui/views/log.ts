/**
 * The Log tab in the right sidebar: the plugin's log records as they come (src/log/sinks/view.ts),
 * newest first, with a level and an area filter, a box to copy them from, and Clear. A record's `path` opens the note.
 * Alerts (failed actions, confirmations) stay Obsidian notices; this tab is where everything else goes.
 * Built on Obsidian's ItemView; no other component shows LogTape records in Obsidian.
 */
import { ButtonComponent, DropdownComponent, ItemView, type WorkspaceLeaf } from 'obsidian';
import { showToCopy } from '../modals/copy';
import { LOG_AREAS, LOG_LEVELS, type LogLevel } from '../../core/settings/types';
import type { FileRecord } from '../../log/record';
import type { LogBook } from '../../log/sinks/view';
import { action } from '../action';

export const LOG_VIEW = 'osbase-cms-log';

const LEVEL_NAMES: Record<LogLevel, string> = { trace: 'Trace', debug: 'Debug', info: 'Info', warning: 'Warning', error: 'Error', fatal: 'Fatal' };

/** The records the filters let through, newest first. */
export function shownRecords(records: readonly FileRecord[], level: LogLevel, area: string): FileRecord[] {
	const min = LOG_LEVELS.indexOf(level);
	return records
		.filter((r) => LOG_LEVELS.indexOf(r.level as LogLevel) >= min && (area === '' || r.category.split('.')[1] === area))
		.reverse();
}

export class LogView extends ItemView {
	level: LogLevel = 'trace';
	area = '';
	private list!: HTMLElement;

	constructor(
		leaf: WorkspaceLeaf,
		private book: LogBook,
		/** The plugin's name, for the tab title. */
		private pluginName: string,
	) {
		super(leaf);
	}

	getViewType(): string {
		return LOG_VIEW;
	}

	getDisplayText(): string {
		return `${this.pluginName} log`;
	}

	getIcon(): string {
		return 'scroll-text';
	}

	protected onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass('osbase-cms-log');
		const bar = root.createDiv({ cls: 'osbase-cms-log-bar' });
		new DropdownComponent(bar)
			.addOptions(Object.fromEntries(LOG_LEVELS.map((l) => [l, `${LEVEL_NAMES[l]} and up`])))
			.setValue(this.level)
			.onChange((v) => {
				this.level = v as LogLevel;
				this.render();
			}).selectEl.setAttr('aria-label', 'Lowest level shown');
		new DropdownComponent(bar)
			.addOptions({ '': 'Every area', ...Object.fromEntries(LOG_AREAS.map((a) => [a, a])) })
			.setValue(this.area)
			.onChange((v) => {
				this.area = v;
				this.render();
			}).selectEl.setAttr('aria-label', 'Area shown');
		new ButtonComponent(bar)
			.setIcon('copy')
			.setTooltip('Show the records to copy')
			.onClick(action('log', 'Show log to copy', () => this.copy()));
		new ButtonComponent(bar)
			.setIcon('trash-2')
			.setTooltip('Clear the tab (the log file stays)')
			.onClick(() => this.book.clear());
		this.list = root.createDiv({ cls: 'osbase-cms-log-list', attr: { role: 'log', 'aria-live': 'polite' } });
		this.register(this.book.listen(() => this.render()));
		// the tab counts as looked at while it is shown, also after switching to it in the sidebar
		this.registerEvent(this.app.workspace.on('layout-change', () => this.markSeen()));
		this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.markSeen()));
		this.render();
		return Promise.resolve();
	}

	/** Rebuilds the list. */
	render(): void {
		this.list.empty();
		const shown = shownRecords(this.book.all(), this.level, this.area);
		if (shown.length === 0) this.list.createDiv({ cls: 'osbase-cms-log-empty', text: 'No log records yet.' });
		for (const r of shown) this.row(r);
		this.markSeen();
	}

	/** New records count as seen only while the tab is shown. */
	markSeen(): void {
		if (this.containerEl.isShown()) this.book.seen();
	}

	copy(): void {
		showToCopy(this.app, 'Log records', shownRecords(this.book.all(), this.level, this.area).map((r) => JSON.stringify(r)).join('\n'), 'paste them where you need them, for example into a bug report.');
	}

	private row(r: FileRecord): void {
		const row = this.list.createDiv({ cls: 'osbase-cms-log-row', attr: { 'data-level': r.level } });
		const head = row.createDiv({ cls: 'osbase-cms-log-head' });
		head.createSpan({ cls: 'osbase-cms-log-time', text: r.ts.slice(11, 19) });
		head.createSpan({ cls: 'osbase-cms-log-level', text: LEVEL_NAMES[r.level as LogLevel] ?? r.level });
		head.createSpan({ cls: 'osbase-cms-log-area', text: r.category.split('.')[1] ?? r.category });
		row.createDiv({ cls: 'osbase-cms-log-message', text: r.message });
		const path = r.props['path'];
		if (typeof path === 'string' && path !== '') {
			const link = row.createEl('a', { cls: 'osbase-cms-log-path', text: path, href: '#' });
			this.registerDomEvent(link, 'click', (e) => {
				e.preventDefault();
				void this.app.workspace.openLinkText(path, '', false);
			});
		}
		const props = Object.entries(r.props).filter(([k]) => k !== 'notified');
		if (props.length > 0) {
			const details = row.createEl('details', { cls: 'osbase-cms-log-props' });
			details.createEl('summary', { text: 'Details' });
			details.createEl('pre', { text: JSON.stringify(Object.fromEntries(props), null, 2) });
		}
	}
}
