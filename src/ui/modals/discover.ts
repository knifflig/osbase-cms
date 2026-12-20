/**
 * Asks how Autodiscover treats sub-items it would lose or change: remove the ones whose note is gone,
 * overwrite labels that differ. New ones are always added. Obsidian's ConfirmationModal (1.13) with
 * two checkboxes.
 */
import { type App, ConfirmationModal } from 'obsidian';
import type { Discovery } from '../../core/menus';

export interface DiscoverChoice {
	remove: boolean;
	overwrite: boolean;
}

function names(items: ReadonlyArray<{ label: string; target: string }>): string {
	return items.map((i) => (i.label.trim() !== '' ? i.label.trim() : i.target)).join(', ');
}

/** Opens the question and resolves with the choice, or null when the user cancels. */
export function chooseDiscovery(app: App, d: Discovery): Promise<DiscoverChoice | null> {
	return new Promise((resolve) => {
		const choice: DiscoverChoice = { remove: false, overwrite: false };
		let answered = false;
		const content = createFragment((frag) => {
			frag.createEl('p', { text: `${d.added.length === 0 ? 'Nothing new was found.' : `It adds ${d.added.length} new ${d.added.length === 1 ? 'entry' : 'entries'}.`} Choose what happens to the entries you already have.` });
			if (d.missing.length > 0) frag.createEl('p', { text: `No longer in the folder: ${names(d.missing)}.` });
			if (d.changed.length > 0) frag.createEl('p', { text: `With another label than Autodiscover finds (overwriting clears it, so the entry shows its note's title): ${names(d.changed.map((c) => c.item))}.` });
		});
		const modal = new ConfirmationModal(app);
		modal.setTitle('Autodiscover');
		modal.setContent(content);
		if (d.missing.length > 0) modal.addCheckbox('Remove entries that no longer exist', (v: boolean) => (choice.remove = v));
		if (d.changed.length > 0) modal.addCheckbox('Overwrite changed entries', (v: boolean) => (choice.overwrite = v));
		modal.addButton((b) =>
			b
				.setButtonText('Apply')
				.setCta()
				.onClick(() => {
					answered = true;
					resolve(choice);
				}),
		);
		modal.addCancelButton();
		modal.onClose = () => {
			if (!answered) resolve(null);
		};
		modal.open();
	});
}
