/**
 * New notes: which properties a note of each type starts with, and where it goes. Pure, so that
 * the unit tests can check it; src/features/notes/create.ts writes the notes with Obsidian's API.
 */
import type { LinkProperty, TypedProperty } from './settings/types';
import type { NoteKind } from './schema/properties';

/** The built-in properties a new note starts with, in this order; everything else stays optional. */
const START: Readonly<Record<NoteKind, readonly string[]>> = {
	page: ['title', 'description', 'draft', 'up', 'cover', 'coverAlt'],
	content: ['title', 'description', 'date', 'draft', 'tags', 'cover', 'coverAlt'],
	entry: ['title', 'description'],
	media: ['file', 'alt', 'caption', 'credit', 'width', 'height'],
};

const LISTS = new Set(['tags', 'aliases', 'same']);

/** YYYY-MM-DDTHH:MM in local time, as Obsidian's date-and-time property writes it. */
export function localDateTime(d: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Frontmatter of a new note. Pages and content start as drafts; the registered properties of the
 * note's area follow the built-in ones (`links`: link properties of pages or the content base,
 * `typed`: properties of the collection). `values` fill or add properties (e.g. `up` for a child
 * page). Empty properties are present but null, as Obsidian writes them.
 */
export function newFrontmatter(
	kind: NoteKind,
	title: string,
	values: Record<string, unknown> = {},
	now = new Date(),
	links: readonly LinkProperty[] = [],
	typed: readonly TypedProperty[] = [],
): Record<string, unknown> {
	const fm: Record<string, unknown> = {};
	for (const key of START[kind]) {
		if (key === 'title') fm[key] = title;
		else if (key === 'draft') fm[key] = true;
		else if (key === 'date') fm[key] = localDateTime(now);
		else fm[key] = LISTS.has(key) ? [] : null;
	}
	for (const p of links) fm[p.name] = p.type === 'list' ? [] : null;
	for (const p of typed) fm[p.name] = p.type === 'multitext' ? [] : p.type === 'checkbox' ? false : null;
	return { ...fm, ...values };
}

/** A file name Obsidian accepts on every platform: no \ / : * ? " < > | # ^ [ ] and no leading dot. */
export function safeFileName(title: string): string {
	const name = title.replace(/[\\/:*?"<>|#^[\]]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
	return name === '' ? 'Untitled' : name;
}

/**
 * Links that change when a chapter is inserted after `current`: the new chapter sits between it and
 * the chapter that followed it, so the new note, `current` and that following chapter all change.
 */
export function insertChapter(up: unknown, currentLink: string, newLink: string, following: unknown): {
	created: Record<string, unknown>;
	current: Record<string, unknown>;
	following: Record<string, unknown> | null;
} {
	const hasFollowing = typeof following === 'string' && following.trim() !== '';
	return {
		created: { up: up ?? null, prev: currentLink, next: hasFollowing ? following : null },
		current: { next: newLink },
		following: hasFollowing ? { prev: newLink } : null,
	};
}
