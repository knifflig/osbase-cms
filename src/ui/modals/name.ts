/** Asks for a name (content base, collection, property, menu, language code); `taken` are the names in use. */
import { type App, Modal, Setting } from 'obsidian';
import { nameProblem } from '../../core/rules/names';

export class NameModal extends Modal {
	private value = '';
	private error: HTMLElement | null = null;

	constructor(
		app: App,
		private heading: string,
		private description: string,
		private taken: readonly string[],
		private done: (name: string) => void,
		private reserved: readonly string[] = [],
		private check: (value: string) => string | null = (v) => nameProblem(v, taken, reserved),
		private field = 'Name',
		/** The field's value when the modal opens. */
		private initial = '',
	) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		new Setting(this.contentEl)
			.setName(this.field)
			.setDesc(this.description)
			.addText((text) => {
				text.inputEl.addEventListener('keydown', (e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						this.submit();
					}
				});
				text.setValue(this.initial);
				this.value = this.initial;
				text.onChange((v) => {
					this.value = v;
					this.error?.setText('');
				});
				window.setTimeout(() => text.inputEl.focus(), 0);
			});
		this.error = this.contentEl.createDiv({ cls: 'mod-warning' });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((b) => b.setButtonText('Create').setCta().onClick(() => this.submit()));
	}

	/** Hands over the trimmed name, or shows why it can't be used. */
	submit(value = this.value): void {
		const problem = this.check(value);
		if (problem !== null) {
			this.error?.setText(problem);
			return;
		}
		this.close();
		this.done(value.trim());
	}
}
