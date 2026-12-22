// HTML in notes: a note's raw HTML (a hero, two columns, a styled link) becomes part of its body, through
// an allowlist. Its own chunk, loaded only for a body that contains HTML (src/markdown/markdown.ts
// hasHtml), because rehype-raw brings an HTML parser (parse5) that would not fit the markdown chunk's
// budget.
//
// Upstream first: rehype-raw (7.0.0) parses the HTML into the tree, rehype-sanitize (6.0.0, GitHub's
// sanitizer) keeps only what `schema` allows. Own code only for what neither covers: the `style`
// declaration filter (hast-util-sanitize allows or drops a whole attribute; it cannot read CSS) and the
// vault image references (`<img src="hero-card.svg">` names a vault file, like ![[hero-card.svg]]).
//
// The rules (each has a test in html.test.ts):
// - tags: layout and text (div, span, section, p, a, br, strong, em, img, figure, figcaption, details,
//   summary, table, ul, ol, li, h1–h6, blockquote, code, pre) plus what the markdown itself makes
//   (callouts, footnotes, task lists, tables, <mark>, <del>, <hr>, <sup>, embeds); script, style, iframe,
//   object, embed, svg, math, template, form controls and anything else are removed, the dangerous ones
//   with their content;
// - attributes: style, class, href, title, alt, src, width, height, id, plus the markdown's own; never on*;
// - URLs (href, src): relative addresses, #anchors, http(s), mailto: and tel: for links (as markdown links
//   allow); images only from the site, its Supabase project or the vault: never data:, javascript: or
//   another host (the body shows an image from another host as a link, src/markdown/body.tsx), so the
//   privacy rule holds;
// - style: only declarations of type, colour, spacing, border, flex and grid, sizing, text-align,
//   opacity, transform, transition and animation, and custom properties; never url(), expression(),
//   image-set(), @import, escapes or comments, and position only static or relative. Theme tokens work
//   in values (`color: var(--signal)`), so HTML follows the site's theme and dark mode.
import type { Element, Root } from 'hast';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { type Options as Schema } from 'rehype-sanitize';
import type { PluggableList } from 'unified';
import { visit } from 'unist-util-visit';
import type { MediaRow } from '@/cms/schemas';

const HTML_TAGS = ['div', 'span', 'section', 'p', 'a', 'br', 'strong', 'em', 'b', 'i', 'img', 'figure', 'figcaption', 'details', 'summary', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'code', 'pre'];
// what remark-rehype and src/markdown/obsidian.ts make besides those
const MARKDOWN_TAGS = ['aside', 'hr', 'del', 'mark', 'sup', 'input', 'cms-media'];
const COMMON = ['style', 'className', 'title', 'id', 'width', 'height', 'align', 'dir', 'lang', 'ariaLabel', 'ariaDescribedBy', 'ariaHidden', 'data*'];

export const schema: Schema = {
	tagNames: [...HTML_TAGS, ...MARKDOWN_TAGS],
	attributes: {
		'*': COMMON,
		a: ['href', 'dataFootnoteRef', 'dataFootnoteBackref'],
		img: ['src', 'alt'],
		details: ['open'],
		code: ['className'],
		input: [
			['type', 'checkbox'],
			['disabled', true],
			'checked',
		],
		th: ['colSpan', 'rowSpan', 'scope'],
		td: ['colSpan', 'rowSpan'],
		ol: ['start'],
		'cms-media': ['mediaKey', 'alt', 'inline'],
	},
	required: { input: { disabled: true, type: 'checkbox' } },
	protocols: { href: ['http', 'https', 'mailto', 'tel'], src: ['http', 'https'] },
	// the ids stay as written: [[#Heading]], "On this page" and the footnotes link to them
	clobber: [],
	clobberPrefix: '',
	strip: ['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'textarea', 'select', 'option', 'button', 'title', 'frame', 'frameset', 'applet', 'audio', 'video', 'canvas', 'form'],
	allowComments: false,
	allowDoctypes: false,
};

// ── style ────────────────────────────────────────────────────────────────────────────────────────────

const PROPERTIES = new Set([
	// type
	'font', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'font-stretch', 'font-feature-settings', 'font-variation-settings',
	'line-height', 'letter-spacing', 'word-spacing', 'text-transform', 'text-decoration', 'text-decoration-line', 'text-decoration-color',
	'text-decoration-style', 'text-decoration-thickness', 'text-underline-offset', 'text-align', 'text-indent', 'text-wrap', 'text-shadow',
	'white-space', 'word-break', 'overflow-wrap', 'hyphens', 'vertical-align', 'list-style', 'list-style-type', 'list-style-position',
	// colour
	'color', 'background', 'background-color', 'opacity', 'box-shadow', 'filter', 'mix-blend-mode',
	// spacing
	'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-block', 'margin-block-start', 'margin-block-end',
	'margin-inline', 'margin-inline-start', 'margin-inline-end',
	'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-block', 'padding-block-start', 'padding-block-end',
	'padding-inline', 'padding-inline-start', 'padding-inline-end', 'gap', 'row-gap', 'column-gap',
	// flex and grid
	'display', 'flex', 'flex-direction', 'flex-wrap', 'flex-flow', 'flex-grow', 'flex-shrink', 'flex-basis', 'order',
	'justify-content', 'justify-items', 'justify-self', 'align-content', 'align-items', 'align-self', 'place-content', 'place-items', 'place-self',
	'grid', 'grid-template', 'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'grid-column', 'grid-column-start',
	'grid-column-end', 'grid-row', 'grid-row-start', 'grid-row-end', 'grid-area', 'grid-auto-flow', 'grid-auto-columns', 'grid-auto-rows',
	'columns', 'column-count', 'column-width',
	// sizing
	'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'inline-size', 'block-size', 'min-inline-size', 'max-inline-size',
	'aspect-ratio', 'box-sizing', 'object-fit', 'object-position', 'overflow', 'overflow-x', 'overflow-y', 'position',
	// border
	'border-radius', 'border-collapse', 'outline', 'outline-offset',
	// motion
	'transform', 'transform-origin', 'rotate', 'scale', 'translate', 'transition', 'transition-property', 'transition-duration',
	'transition-timing-function', 'transition-delay', 'animation', 'animation-name', 'animation-duration', 'animation-timing-function',
	'animation-delay', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode', 'animation-play-state',
]);
// any border-* longhand (border, border-top-color, border-inline-start-width, …)
const BORDER = /^border(-(top|right|bottom|left|block|inline|block-start|block-end|inline-start|inline-end))?(-(width|style|color))?$/;
// what may never appear in a value: resources (url(), image-set(), src()), old IE script, escapes and
// comments that could hide either, markup
const FORBIDDEN = /url\s*\(|image-set\s*\(|image\s*\(|src\s*\(|element\s*\(|expression\s*\(|javascript:|vbscript:|@import|\\|\/\*|[<>{}]/i;
const POSITIONS = new Set(['static', 'relative']);

/** The declarations of a style attribute (split at `;` outside quotes and brackets). */
function declarations(style: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let quote = '';
	let start = 0;
	for (let i = 0; i < style.length; i++) {
		const c = style[i];
		if (quote) {
			if (c === quote) quote = '';
		} else if (c === '"' || c === "'") quote = c;
		else if (c === '(') depth++;
		else if (c === ')') depth = Math.max(0, depth - 1);
		else if (c === ';' && depth === 0) {
			out.push(style.slice(start, i));
			start = i + 1;
		}
	}
	out.push(style.slice(start));
	return out;
}

/** A style attribute with only the allowed declarations ('' when none is left). */
export function cleanStyle(style: string): string {
	return declarations(style)
		.flatMap((d) => {
			const colon = d.indexOf(':');
			if (colon === -1) return [];
			const name = d.slice(0, colon).trim().toLowerCase();
			const value = d.slice(colon + 1).trim();
			if (!value || FORBIDDEN.test(value)) return [];
			const custom = /^--[a-z0-9_-]+$/i.test(name);
			if (!custom && !PROPERTIES.has(name) && !BORDER.test(name)) return [];
			if (name === 'position' && !POSITIONS.has(value.replace(/\s*!important$/i, '').toLowerCase())) return [];
			return [`${custom ? d.slice(0, colon).trim() : name}: ${value}`];
		})
		.join('; ');
}

// ids of the app's own landmarks, which an id in a note must not take over
const RESERVED_IDS = new Set(['root', 'main', 'cms-theme']);

/** After the sanitizer: every style filtered, reserved ids dropped. */
export function rehypeCleanAttributes() {
	return (tree: Root) => {
		visit(tree, 'element', (node: Element) => {
			const { style, id } = node.properties;
			if (typeof style === 'string') {
				const clean = cleanStyle(style);
				if (clean) node.properties.style = clean;
				else delete node.properties.style;
			}
			if (typeof id === 'string' && RESERVED_IDS.has(id)) delete node.properties.id;
		});
	};
}

// ── vault images ─────────────────────────────────────────────────────────────────────────────────────

/** The file name of a src that names a vault file: no scheme, no host, no query (`hero-card.svg`, `_attachments/hero-card.svg`). */
export function vaultName(src: string): string | null {
	if (!src || /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//') || src.startsWith('/') || /[?#]/.test(src)) return null;
	let name = src.split('/').pop() ?? '';
	try {
		name = decodeURIComponent(name);
	} catch {
		// a malformed escape: the name as written
	}
	return /\.[a-z0-9]+$/i.test(name) ? name : null;
}

/**
 * `<img src="hero-card.svg">` naming a vault file becomes an embed (`cms-media`), signed with the page's
 * other files: the page's own file of that name when it has one (an ![[embed]] of it, its cover), else
 * `vaultName`, which the body looks up by name (src/markdown/body.tsx).
 */
export function rehypeVaultImages({ media }: { media: readonly MediaRow[] }) {
	const byName = new Map<string, MediaRow>();
	for (const row of media) {
		if (row.name) byName.set(row.name.toLowerCase(), row);
		byName.set(row.key.toLowerCase(), row);
	}
	return (tree: Root) => {
		visit(tree, 'element', (node: Element) => {
			if (node.tagName !== 'img') return;
			const src = typeof node.properties.src === 'string' ? node.properties.src : '';
			const row = byName.get(src.toLowerCase());
			const name = row ? null : vaultName(src);
			if (!row && !name) return;
			const { alt, style, className, width, height, title } = node.properties;
			node.tagName = 'cms-media';
			node.properties = { mediaKey: row?.key, vaultName: name ?? undefined, alt, style, className, width, height, title, inline: true, html: true };
		});
	};
}

/** The plugins that turn a body's HTML into elements, between remark-rehype and rehype-slug. */
export function htmlPlugins(media: readonly MediaRow[]): PluggableList {
	return [rehypeRaw, [rehypeSanitize, schema], rehypeCleanAttributes, [rehypeVaultImages, { media }]];
}
