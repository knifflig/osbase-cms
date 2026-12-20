/** Picks where a new note goes: a content base, the pages folder, a menu's folder or a collection. */
import { type App, FuzzySuggestModal } from 'obsidian';
import type { NoteTarget } from '../../core/location/targets';

export class TargetModal extends FuzzySuggestModal<NoteTarget> {
	constructor(app: App, private targets: NoteTarget[], private done: (t: NoteTarget) => void) {
		super(app);
		this.setPlaceholder('Where should the new note go?');
	}

	getItems(): NoteTarget[] {
		return this.targets;
	}

	getItemText(t: NoteTarget): string {
		return t.label;
	}

	onChooseItem(t: NoteTarget): void {
		this.done(t);
	}
}
