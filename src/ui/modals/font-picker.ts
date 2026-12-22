/**
 * The searchable font picker of Publishing → Theme → Fonts, like Obsidian's own under Appearance: a
 * fuzzy search over the fonts the website can use (./../settings/font-choices.ts), each shown with a
 * sample line in that font. Obsidian's FuzzySuggestModal, as TargetModal.
 */
import { type App, type FuzzyMatch, FuzzySuggestModal } from 'obsidian';
import { loadCustomFont } from '../../adapters/themes';
import type { FontOption } from '../settings/font-choices';

const SAMPLE = 'The quick brown fox jumps over the lazy dog';

export class FontPickerModal extends FuzzySuggestModal<FontOption> {
	constructor(
		app: App,
		private options: FontOption[],
		private done: (o: FontOption) => void,
		heading: string,
	) {
		super(app);
		this.setPlaceholder(`Search fonts for ${heading.toLowerCase()}…`);
	}

	getItems(): FontOption[] {
		return this.options;
	}

	getItemText(o: FontOption): string {
		return o.label;
	}

	renderSuggestion(m: FuzzyMatch<FontOption>, el: HTMLElement): void {
		const o = m.item;
		if (o.custom !== null) loadCustomFont(this.app, el.ownerDocument, o.custom);
		el.addClass('osbase-cms-font-option');
		el.createDiv({ cls: 'osbase-cms-font-option-name', text: o.label });
		el.createDiv({ cls: 'osbase-cms-font-option-detail', text: o.detail });
		el.createDiv({ cls: 'osbase-cms-font-sample', text: SAMPLE }).setCssProps({ '--osbase-cms-sample-font': o.family });
	}

	onChooseItem(o: FontOption): void {
		this.done(o);
	}
}
