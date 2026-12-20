/** Slugs, file names and conflict copies (same rules as cms.slugify and cms.is_conflict_copy). */

/** lower case, ä/ö/ü/ß transliterated, every other run of non [a-z0-9] becomes one hyphen. */
export function slugify(text: string): string {
	return text
		.toLowerCase()
		.replace(/ä/g, 'ae')
		.replace(/ö/g, 'oe')
		.replace(/ü/g, 'ue')
		.replace(/ß/g, 'ss')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** File name without folders and without the `.md` extension. */
export function baseName(path: string): string {
	const name = path.slice(path.lastIndexOf('/') + 1);
	return name.replace(/\.md$/i, '');
}

/** SupaBase Jump names conflict copies `<name> (conflict <device> <yyyy-mm-dd> <hhmm>).md`. */
export function isConflictCopy(path: string): boolean {
	return /\(conflict .+ \d{4}-\d{2}-\d{2} \d{4}\)\.md$/.test(path);
}
