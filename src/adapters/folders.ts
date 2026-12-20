/**
 * The files of a few folders, found by walking them (Vault.recurseChildren, public API). The plugin
 * reads only the folders the CMS uses (core/location/folders.ts cmsRoots) and never lists the whole
 * vault (vault.getFiles / getMarkdownFiles), so it does not see notes outside them.
 */
import { type App, TFile, type TFolder, Vault } from 'obsidian';

/** Every file below the given folders ('' or '/' = the vault root), each once, `ext` to filter. */
export function filesIn(app: App, roots: readonly string[], ext?: string): TFile[] {
	const found = new Map<string, TFile>();
	for (const root of roots) {
		const folder: TFolder | null = root === '' || root === '/' ? app.vault.getRoot() : app.vault.getFolderByPath(root);
		if (folder === null) continue;
		Vault.recurseChildren(folder, (f) => {
			if (f instanceof TFile && (ext === undefined || f.extension === ext)) found.set(f.path, f);
		});
	}
	return [...found.values()];
}
