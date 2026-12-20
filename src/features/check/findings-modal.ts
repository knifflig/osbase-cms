/** The findings of a check, each with a link to its note. */
import { type App, Modal } from 'obsidian';
import { openFile } from '../../adapters/vault';
import { runAction } from '../../ui/action';
import type { Finding } from './check';

export class FindingsModal extends Modal {
	constructor(app: App, private heading: string, private findings: Finding[]) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(this.heading);
		if (this.findings.length === 0) {
			this.contentEl.createEl('p', { text: 'No problems found.' });
		}
		const list = this.contentEl.createEl('ul');
		for (const f of this.findings) {
			const item = list.createEl('li');
			const link = item.createEl('a', { text: f.file.path, href: '#' });
			link.addEventListener('click', (e) => {
				e.preventDefault();
				this.close();
				void runAction('check', 'Open note', () => openFile(this.app, f.file));
			});
			item.appendText(` — ${f.message} (${f.code})`);
		}
		this.contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Some problems are only found by the database (taken addresses, loops in "up"): see the cms_issues view.',
		});
	}
}
