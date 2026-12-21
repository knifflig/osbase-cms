// Joins class names, skipping empty ones. For the first page's own components, whose classes never
// conflict: `cn` (Tailwind-aware merging, src/lib/utils.ts) costs about 7 KB gzipped and stays with the
// ui components that need it.
export function cx(...names: (string | false | null | undefined)[]): string {
	return names.filter(Boolean).join(' ');
}
