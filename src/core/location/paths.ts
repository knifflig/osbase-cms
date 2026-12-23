/** Vault paths as the CMS compares them (same rules in the setup SQL, supabase/versions). */

/** A folder path as the vault stores it: forward slashes, no leading, trailing or double slashes. */
export function cleanFolder(path: string): string {
	return path.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

/** Whether the note at `path` is a folder note: named exactly like the folder it is in. */
export function isFolderNote(path: string): boolean {
	const parts = path.replace(/\.md$/i, '').split('/');
	return parts.length > 1 && parts[parts.length - 1] === parts[parts.length - 2];
}

/** `path` relative to `folder`, or null if it is not inside it; '' is the vault root. */
export function below(path: string, folder: string): string | null {
	if (folder === '') return path;
	return path.startsWith(folder + '/') ? path.slice(folder.length + 1) : null;
}

/** Joins path parts, leaving out empty ones. */
export function join(...parts: string[]): string {
	return parts.filter((p) => p !== '').join('/');
}
