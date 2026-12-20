/** Links in properties and notes as the database reads them (cms.parse_link, cms.add_refs). */
import { MEDIA_TYPES } from '../schema/properties';

/** A link written in a property or a note: a note or file, with an optional heading and label. */
export interface ParsedLink {
	target: string;
	heading: string | null;
	label: string | null;
	/** `|300` or `|300x200` on an embed. */
	size: string | null;
	embed: boolean;
}

/**
 * One property value or link as the database reads it: `[[x#h|label]]`, `![[x]]`, `[label](x)`,
 * `![alt](x)`, a vault path, or a URL (`{ url }`). Quotes that SupaBase Jump keeps are removed,
 * and `[x]` (what Jump makes of an unquoted `[[x]]`) counts as a link.
 */
export function parseLink(value: string): ParsedLink | { url: string } | null {
	let v = value.trim();
	if (/^".*"$|^'.*'$/.test(v)) v = v.slice(1, -1).trim();
	if (v === '') return null;
	let m = /^(!?)\[\[([^[\]|#^]*)(?:[#^]([^[\]|]*))?(?:\|([^[\]]*))?\]\]$/.exec(v);
	if (m) return withLabel(m[2] ?? '', m[3] ?? null, m[4] ?? null, m[1] === '!');
	m = /^(!?)\[([^[\]]*)\]\((?:<([^<>]+)>|([^()<>\s]+))(?:\s+"[^"]*")?\)$/.exec(v);
	if (m) {
		const target = m[3] ?? m[4] ?? '';
		if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return { url: target };
		const hash = target.indexOf('#');
		const path = decode(hash < 0 ? target : target.slice(0, hash));
		return withLabel(path, hash < 0 ? null : decode(target.slice(hash + 1)), m[2] ?? null, m[1] === '!');
	}
	m = /^\[([^[\]]+)\]$/.exec(v);
	if (m) return withLabel(m[1] ?? '', null, null, false);
	if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return { url: v };
	return withLabel(v, null, null, false);
}

function decode(s: string): string {
	try {
		return decodeURIComponent(s);
	} catch {
		// a lone % is not an escape: the text stays as written (cms.parse_link does the same)
		return s;
	}
}

function withLabel(target: string, heading: string | null, label: string | null, embed: boolean): ParsedLink | null {
	const t = target.trim();
	if (t === '') return null;
	let size: string | null = null;
	let rest: string | null = null;
	for (const part of (label ?? '').split('|')) {
		if (size === null && /^\d+(x\d+)?$/.test(part.trim())) size = part.trim();
		else if (part.trim() !== '') rest = rest === null ? part.trim() : `${rest}|${part.trim()}`;
	}
	return { target: t, heading: heading?.trim() || null, label: rest, size, embed };
}

/** File extension (lower case) of a link target, or '' for a note. */
export function extension(target: string): string {
	const name = target.slice(target.lastIndexOf('/') + 1);
	const dot = name.lastIndexOf('.');
	return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** An `icon` written as a bare file name counts as an image only with these extensions (same list in `cms.add_refs`). */
export const ICON_IMAGE_RE = /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i;

/** The code for a link that resolves to nothing: an embedded file with an extension is missing media (as in `cms.rebuild`). */
export function unresolvedCode(target: string, embedded: boolean): 'missing-media' | 'broken-link' {
	const ext = extension(target);
	return embedded && ext !== '' && ext !== 'md' ? 'missing-media' : 'broken-link';
}

export function isImage(target: string): boolean {
	return MEDIA_TYPES[extension(target)]?.[1] === 'image';
}

/** The link target without its heading or block reference. */
export function linkpath(target: string): string {
	const hash = target.search(/[#^]/);
	return hash < 0 ? target : target.slice(0, hash);
}

/**
 * The strings of a property value. An unquoted [[x]] in YAML is a nested list, which Obsidian gives
 * as [["x"]] and Jump stores as "[x]"; both mean the link x (cms.parse_link accepts "[x]" too).
 */
export function propertyValues(value: unknown): string[] {
	const one = (v: unknown): string | null => {
		if (typeof v === 'string') return v;
		if (Array.isArray(v) && v.length === 1 && typeof v[0] === 'string') return `[[${v[0]}]]`;
		return null;
	};
	if (Array.isArray(value)) {
		const single = one(value);
		if (single !== null && Array.isArray(value[0])) return [single];
		return value.map(one).filter((v): v is string => v !== null);
	}
	const v = one(value);
	return v === null ? [] : [v];
}
