/** Rules for names the user types: bases, collections, properties, menus, language codes. */

/** A name for a base, collection or property: letters, digits, hyphen and underscore; not taken. */
export function nameProblem(value: string, taken: readonly string[], reserved: readonly string[] = []): string | null {
	const v = value.trim();
	if (v === '') return 'Enter a name.';
	if (!/^[\p{L}\p{N}_-]+$/u.test(v)) return 'Use only letters, digits, hyphens and underscores.';
	if (taken.includes(v)) return `"${v}" already exists.`;
	if (reserved.includes(v)) return `"${v}" is a built-in property.`;
	return null;
}

/** A language code: a name compared in lower case, as it is stored (`DE` is taken when `de` exists). */
export function codeProblem(value: string, taken: readonly string[]): string | null {
	return nameProblem(value.trim().toLowerCase(), taken.map((t) => t.toLowerCase()));
}
