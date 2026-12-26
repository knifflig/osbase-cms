/**
 * Note ↔ address: the rows of `public.cms_note_paths(p_vault_id)` (the site's editor only; empty for anyone
 * else) as a two-way map, so the preview can show a note's page and "Edit note" can open the note of the
 * page shown. Addresses are compared as the app has them: decoded, without a trailing slash.
 */

/** One row of cms_note_paths. */
export interface NotePathRow {
	file_path: string;
	path: string;
	lang: string;
}

/** The rows of an rpc answer that have the expected shape; anything else is left out. */
export function noteRows(data: unknown): NotePathRow[] {
	if (!Array.isArray(data)) return [];
	return data.flatMap((r: unknown) => {
		if (typeof r !== 'object' || r === null) return [];
		const { file_path, path, lang } = r as Record<string, unknown>;
		return typeof file_path === 'string' && typeof path === 'string' && file_path !== '' && path !== '' ? [{ file_path, path, lang: typeof lang === 'string' ? lang : '' }] : [];
	});
}

/** An address as the app's router has it: one leading slash, no trailing one. */
export function addressKey(address: string): string {
	return `/${address.replace(/^\/+|\/+$/g, '')}`;
}

export class NotePaths {
	private readonly byFile = new Map<string, string>();
	private readonly byAddress = new Map<string, string>();

	constructor(rows: readonly NotePathRow[] = []) {
		for (const r of rows) {
			// a note has one address; the first row wins, as for an address
			if (!this.byFile.has(r.file_path)) this.byFile.set(r.file_path, r.path);
			const key = addressKey(r.path);
			if (!this.byAddress.has(key)) this.byAddress.set(key, r.file_path);
		}
	}

	get size(): number {
		return this.byFile.size;
	}

	/** The address of a note (vault path), as the database has it; null if it has none. */
	addressOf(file: string): string | null {
		return this.byFile.get(file) ?? null;
	}

	/** The note (vault path) of an address; null if none. */
	noteAt(address: string): string | null {
		return this.byAddress.get(addressKey(address)) ?? null;
	}
}
