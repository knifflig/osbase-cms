/**
 * Shows a text to copy (SQL, the debug report, log records) in a read-only box, selected, so the user
 * copies it with Cmd/Ctrl+C. The plugin never reads the clipboard; it writes to it only from a copy
 * button (Publishing → Address on this computer, the setup helper's SQL: src/adapters/clipboard.ts).
 */
import { type App, Modal, Setting } from 'obsidian';

export class CopyModal extends Modal {
	constructor(
		app: App,
		private readonly heading: string,
		readonly text: string,
		private readonly hint: string,
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		this.contentEl.createEl('p', { text: this.hint });
		const box = this.contentEl.createEl('textarea', { cls: 'osbase-cms-copy-text', attr: { readonly: 'true', rows: '14', spellcheck: 'false', 'aria-label': this.heading } });
		box.value = this.text;
		const selectAll = (): void => {
			box.focus();
			box.select();
			// select() scrolls to the end; the start of the text is what the reader looks for
			box.scrollTop = 0;
		};
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText('Select all').setCta().onClick(selectAll))
			.addButton((b) => b.setButtonText('Close').onClick(() => this.close()));
		selectAll();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Opens the box with `text`; `where` says where to paste it. */
export function showToCopy(app: App, heading: string, text: string, where: string): void {
	new CopyModal(app, heading, text, `Select all and copy it (Cmd+C on a Mac, Ctrl+C elsewhere), then ${where}`).open();
}
