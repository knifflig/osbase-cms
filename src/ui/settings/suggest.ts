/**
 * Input suggestions for settings that hold a vault path: Obsidian's AbstractInputSuggest. Choosing a
 * file writes its vault path (pages/home.md), the explicit form the settings use; a typed [[link]]
 * keeps working.
 */
import { AbstractInputSuggest, type App, type TFile, type TextComponent } from 'obsidian';
import { filesIn } from '../../adapters/folders';

/** A choice: a vault file, or a named target (a content base or collection) with what it is. */
export type PathChoice = { kind: 'file'; file: TFile } | { kind: 'named'; name: string; what: string };

export class PathSuggest extends AbstractInputSuggest<PathChoice> {
	constructor(
		app: App,
		private input: HTMLInputElement,
		private choose: (value: string) => void,
		/** The folders to suggest files from: the CMS folders, never the whole vault. */
		private roots: () => readonly string[],
		/** Which files to offer; all by default. */
		private accept: (file: TFile) => boolean = () => true,
		/** Named targets offered before the files. */
		private named: () => Array<{ name: string; what: string }> = () => [],
	) {
		super(app, input);
	}

	protected getSuggestions(query: string): PathChoice[] {
		const q = query.toLowerCase();
		const named: PathChoice[] = this.named()
			.filter((n) => n.name.toLowerCase().includes(q))
			.map((n) => ({ kind: 'named', ...n }));
		const files: PathChoice[] = filesIn(this.app, this.roots())
			.filter((f) => this.accept(f) && f.path.toLowerCase().includes(q))
			.slice(0, 50)
			.map((file) => ({ kind: 'file', file }));
		return [...named, ...files];
	}

	renderSuggestion(c: PathChoice, el: HTMLElement): void {
		el.setText(c.kind === 'file' ? c.file.path : `${c.name} (${c.what})`);
	}

	selectSuggestion(c: PathChoice): void {
		const value = c.kind === 'file' ? c.file.path : c.name;
		this.input.value = value;
		this.choose(value);
		this.close();
	}
}

export const isNote = (f: TFile): boolean => f.extension === 'md';
export const isImage = (f: TFile): boolean => /^(png|jpe?g|gif|webp|svg|avif|ico)$/i.test(f.extension);

/** Adds the suggest to a text field: typing saves through `save`; choosing also redraws via `chosen`. */
export function withPathSuggest(app: App, text: TextComponent, roots: () => readonly string[], save: (v: string) => void, chosen: () => void, accept?: (f: TFile) => boolean, named?: () => Array<{ name: string; what: string }>): void {
	text.onChange(save);
	new PathSuggest(app, text.inputEl, (v) => {
		save(v);
		chosen();
	}, roots, accept, named);
}
