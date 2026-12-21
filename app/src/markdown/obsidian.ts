// Obsidian's own syntax on top of CommonMark and GFM, and every link to a vault note or file resolved
// through the entry's cms_links rows; the app's version of the starter's docs/lib/markdown/obsidian.ts.
//
// Own code, after checking upstream: the starter parses Obsidian syntax with
// @quartz-community/remark-obsidian 2.3.0, but that package ships as one prebuilt file with its own
// copies of micromark, character-entities and a vendored remark-parse 8 (about 317 KB minified in the
// browser build), five times the markdown chunk's whole budget (60 KB gzip). Smaller upstream plugins
// each cover one piece (remark-wiki-link, @r4ai/remark-callout) with node shapes of their own. So this
// transform works on the tree remark-parse and remark-gfm already made: CommonMark leaves `[[Note]]`,
// `![[file]]`, `==mark==`, `%%comment%%` and `^[note]` as plain text (an undefined reference is text),
// so they are found in text nodes, never in code. What the starter's pipeline does and this does not:
// syntax split by emphasis inside it (`==**bold**==`), and math (`$x$` stays text; the starter showed
// it as code).
//
//   [[Note]], [[Note#Heading|label]], [text](note.md) -> a link to the note's CMS address (text only
//     when the reader may not read it); ![[image.png|alt]] -> a <cms-media> element for the media
//     renderer (src/markdown/body.tsx); callouts -> <aside>/<details>; ==highlight== -> <mark>;
//     %%comments%% are dropped; ^[inline footnotes] -> numbered footnotes.
// Links are matched by target and heading, in body order, the way the CMS extracted them.
import GithubSlugger from 'github-slugger';
import type { Blockquote, Link as MdLink, Nodes, Paragraph, Parent, PhrasingContent, Root, RootContent, Text } from 'mdast';
import { SKIP, visit, type VisitorResult } from 'unist-util-visit';
import type { LinkRow } from '@/cms/schemas';

const slugger = new GithubSlugger();
/** The anchor of a heading, as rehype-slug writes it. */
export const headingId = (heading: string) => {
	slugger.reset();
	return slugger.slug(heading);
};

/** `target#heading|alias` of a wikilink. */
export function parseWikilink(inner: string): { path: string; heading: string | null; alias: string | null } {
	const bar = inner.indexOf('|');
	const ref = bar === -1 ? inner : inner.slice(0, bar);
	const alias = bar === -1 ? null : inner.slice(bar + 1).trim() || null;
	const hash = ref.indexOf('#');
	const path = (hash === -1 ? ref : ref.slice(0, hash)).trim();
	const heading = hash === -1 ? null : ref.slice(hash + 1).replace(/^\^/, '').trim() || null;
	return { path, heading, alias };
}

// ![[x]] / [[x]], ==x==, ^[x], %%x%%
const INLINE = /(!?)\[\[([^\]\n]+?)\]\]|==([^=\n]+?)==|\^\[([^\]\n]+?)\]|%%[\s\S]*?%%/g;
// Obsidian's size suffix of an embed: ![[photo.jpg|300]] or |300x200 is a size, not alt text
const SIZE = /^\d+(x\d+)?$/;

type Options = { links: LinkRow[] };

export function remarkCmsObsidian({ links }: Options) {
	return (tree: Root) => {
		const unused = [...links].sort((a, b) => a.position - b.position);
		const definitions: RootContent[] = [];
		let inline = 0;
		const take = (kind: 'link' | 'embed', target: string, heading: string | null) => {
			const norm = (s: string | null) => (s ?? '').trim().toLowerCase();
			const i = unused.findIndex((l) => l.kind === kind && norm(l.target) === norm(target) && norm(l.heading) === norm(heading));
			return i === -1 ? undefined : unused.splice(i, 1)[0];
		};
		const href = (row: LinkRow, heading: string | null) => (row.path ? row.path + (heading ? `#${headingId(heading)}` : '') : null);

		const wikilink = (embed: boolean, inner: string): PhrasingContent => {
			const w = parseWikilink(inner);
			const alias = w.alias && !(embed && SIZE.test(w.alias)) ? w.alias : null;
			const label = alias || (w.heading && !w.path ? w.heading : w.path || w.heading || '');
			if (embed) {
				const row = take('embed', w.path, w.heading);
				if (row?.media) return { type: 'cmsMedia', children: [], data: { hName: 'cms-media', hProperties: { mediaKey: row.media, alt: alias || row.label || '', inline: true } } } as unknown as PhrasingContent;
				const url = row && href(row, w.heading);
				return url ? link(url, label) : text(label);
			}
			// a heading on the same page: [[#Heading]]
			if (!w.path && w.heading) return link(`#${headingId(w.heading)}`, label);
			const row = take('link', w.path, w.heading);
			const url = row && href(row, w.heading);
			return url ? link(url, label) : text(label);
		};

		/** The Obsidian syntax in one text node, as phrasing nodes (null when there is none). */
		const expand = (value: string): PhrasingContent[] | null => {
			const out: PhrasingContent[] = [];
			let at = 0;
			let found = false;
			for (const match of value.matchAll(INLINE)) {
				found = true;
				if (match.index > at) out.push(text(value.slice(at, match.index)));
				at = match.index + match[0].length;
				if (match[2] !== undefined) out.push(wikilink(match[1] === '!', match[2]));
				else if (match[3] !== undefined) out.push({ type: 'emphasis', data: { hName: 'mark' }, children: [text(match[3])] } as unknown as PhrasingContent);
				else if (match[4] !== undefined) {
					const id = `inline-${++inline}`;
					definitions.push({ type: 'footnoteDefinition', identifier: id, label: id, children: [{ type: 'paragraph', children: [text(match[4])] }] });
					out.push({ type: 'footnoteReference', identifier: id, label: id });
				}
				// a %%comment%% leaves nothing
			}
			if (!found) return null;
			if (at < value.length) out.push(text(value.slice(at)));
			return out;
		};

		dropBlockComments(tree);
		visit(tree as Nodes, (node: Nodes, index: number | undefined, parent: Parent | undefined): VisitorResult => {
			if (!parent || index === undefined) return;
			const replace = (...nodes: RootContent[]): VisitorResult => {
				parent.children.splice(index, 1, ...(nodes as typeof parent.children));
				return [SKIP, index + nodes.length] as [typeof SKIP, number];
			};
			switch (node.type) {
				case 'blockquote': {
					const callout = toCallout(node);
					if (callout) parent.children.splice(index, 1, callout as (typeof parent.children)[number]);
					return;
				}
				case 'text': {
					if (parent.type === 'link' || parent.type === 'linkReference') return;
					const nodes = expand(node.value);
					return nodes ? replace(...(nodes as RootContent[])) : undefined;
				}
				case 'link': {
					const url = node.url;
					if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('#')) return;
					// a markdown link to a vault file: resolved by the CMS like a wikilink
					const decoded = safeDecode(url);
					const [target = '', heading = null] = decoded.split('#');
					const row = take('link', target, heading) ?? take('embed', target, heading);
					const resolved = row && href(row, heading);
					if (resolved) node.url = resolved;
					else return replace(...(node.children as RootContent[]));
					return;
				}
			}
		});
		unwrapMedia(tree);
		tree.children.push(...definitions);
	};
}

/** Paragraphs from one starting with %% to one ending with %% (a block comment) are dropped. */
function dropBlockComments(tree: Root): void {
	const first = (node: RootContent) => (node.type === 'paragraph' && node.children[0]?.type === 'text' ? node.children[0].value : null);
	const last = (node: RootContent) => {
		const end = node.type === 'paragraph' ? node.children.at(-1) : undefined;
		return end?.type === 'text' ? end.value : null;
	};
	for (let i = 0; i < tree.children.length; i++) {
		const start = first(tree.children[i] as RootContent);
		if (!start?.startsWith('%%') || (start.length > 2 && /%%\s*$/.test(start.slice(2)) && last(tree.children[i] as RootContent)?.trimEnd().endsWith('%%'))) continue;
		const end = tree.children.findIndex((n, j) => j > i && !!last(n)?.trimEnd().endsWith('%%'));
		if (end === -1) continue;
		tree.children.splice(i, end - i + 1);
		i--;
	}
}

// [!type] with an optional fold sign (+ open, - closed), at the start of a blockquote's first line
const CALLOUT = /^\[!([^\]\s]+)\]([+-]?)[ \t]*/;

/** A blockquote that is an Obsidian callout, as <aside> (or <details> when it folds); else null. */
function toCallout(node: Blockquote): Blockquote | null {
	const [head, ...rest] = node.children;
	const lead = head?.type === 'paragraph' ? head.children[0] : undefined;
	if (!head || head.type !== 'paragraph' || lead?.type !== 'text') return null;
	const match = CALLOUT.exec(lead.value);
	if (!match) return null;
	const type = (match[1] ?? 'note').toLowerCase();
	const fold = match[2] ?? '';
	// the title is the rest of the first line (inline nodes included); what follows it is the body
	const title: PhrasingContent[] = [];
	const body: PhrasingContent[] = [];
	let inTitle = true;
	for (const child of [text(lead.value.slice(match[0].length)), ...head.children.slice(1)]) {
		if (!inTitle) body.push(child);
		else if (child.type === 'break') inTitle = false;
		else if (child.type === 'text' && child.value.includes('\n')) {
			const cut = child.value.indexOf('\n');
			if (cut > 0) title.push(text(child.value.slice(0, cut)));
			if (child.value.length > cut + 1) body.push(text(child.value.slice(cut + 1)));
			inTitle = false;
		} else if (!(child.type === 'text' && !child.value)) title.push(child);
	}
	const foldable = fold !== '';
	const blocks: RootContent[] = [...(body.length ? [{ type: 'paragraph', children: body } satisfies Paragraph] : []), ...rest];
	return {
		type: 'blockquote',
		data: { hName: foldable ? 'details' : 'aside', hProperties: { className: ['callout'], dataCallout: type, open: fold === '+' || undefined } },
		children: [
			{ type: 'paragraph', data: { hName: foldable ? 'summary' : 'p', hProperties: { className: ['callout-title'] } }, children: title.length ? title : [text(type.charAt(0).toUpperCase() + type.slice(1))] } as Paragraph,
			...blocks,
		] as Blockquote['children'],
	};
}

/** A paragraph holding nothing but one embedded file becomes that file (no <figure> inside a <p>). */
function unwrapMedia(tree: Root): void {
	visit(tree as Nodes, 'paragraph', (node: Paragraph, index: number | undefined, parent: Parent | undefined): VisitorResult => {
		if (!parent || index === undefined || node.data?.hName) return;
		const meaningful = node.children.filter((c) => !(c.type === 'text' && !c.value.trim()));
		const only = meaningful[0] as { type: string; data?: { hProperties?: Record<string, unknown> } } | undefined;
		if (meaningful.length !== 1 || only?.type !== 'cmsMedia') return;
		// a block of its own: shown with its caption
		delete only.data?.hProperties?.inline;
		parent.children.splice(index, 1, only as (typeof parent.children)[number]);
	});
}

/** decodeURI, or the address as written when it has a malformed escape. */
function safeDecode(url: string): string {
	try {
		return decodeURI(url);
	} catch {
		// a malformed escape: match the address as written
		return url;
	}
}

const text = (value: string): Text => ({ type: 'text', value });
const link = (url: string, label: string): MdLink => ({ type: 'link', url, children: [text(label)] });
