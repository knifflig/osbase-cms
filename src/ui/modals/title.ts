/** Asks for the title of a new note. */
import { type App, Modal, Setting } from 'obsidian';

export class TitleModal extends Modal {
	private value = '';

	constructor(app: App, private heading: string, private done: (title: string) => void) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		new Setting(this.contentEl).setName('Title').addText((text) => {
			text.inputEl.addEventListener('keydown', (e) => {
				if (e.key === 'Enter') {
					e.preventDefault();
					this.submit();
				}
			});
			text.onChange((v) => (this.value = v));
			window.setTimeout(() => text.inputEl.focus(), 0);
		});
		new Setting(this.contentEl).addButton((b) => b.setButtonText('Create').setCta().onClick(() => this.submit()));
	}

	/** Closes and hands over the title; an empty title does nothing. */
	submit(value = this.value): void {
		if (value.trim() === '') return;
		this.close();
		this.done(value.trim());
	}
}
