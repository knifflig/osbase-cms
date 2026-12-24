/**
 * CSS written for a document, for a shadow root: the plugin's status pages (src/ui/views/status.ts) live
 * in one, with the website's stylesheet (pkg/webapp/status.css, from the pinned web app) and the site's theme
 * (src/core/settings/theme-css.ts). Both put their tokens on :root, which no element of a shadow root
 * matches; its host is :host. So `:root` (in any case) becomes `:host`, and `:root` with conditions
 * becomes `:host(<conditions>)`: attribute selectors, classes, ids and pseudo-classes
 * (`:root[data-theme=dark]` → `:host([data-theme=dark])`, `:root.x` → `:host(.x)`, `:root:hover` →
 * `:host(:hover)`); a pseudo-element stays after it (`:root::before` → `:host::before`).
 *
 * The theme's custom CSS is written for the website's document, where a page's surface is <body>: in the
 * theme sheet (`theme`), a selector that starts with `html` gets `:host` in its place, and `body` at its
 * start (or right after that `html`) gets the page's surface, `.osbase-cms-status-scope`. The website's
 * own sheet has no rules for either (vite/status-css.ts drops them).
 *
 * Text inside quoted strings and comments is never changed (`content: ":root"`).
 *
 * Checked first: a shadow root has no option to treat its host as :root, and adoptedStyleSheets take
 * the CSS as it is.
 */

/** What may follow a selector's subject in the same compound: [attr], .class, #id, :pseudo-class(…) (one level of parentheses inside). */
const CONDITIONS = String.raw`((?:\[[^\]]*\]|\.[\w-]+|#[\w-]+|:(?!:)[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?)*)(?![\w-])`;

const ROOT = new RegExp(String.raw`:root${CONDITIONS}`, 'gi');
/** `html` where a selector starts (after `{`, `}`, `,`, `;` or the sheet's start), in a selector (a `{` before any `;` or `}`). */
const HTML = new RegExp(String.raw`(^|[{},;])(\s*)html${CONDITIONS}(?=[^;{}]*\{)`, 'gi');
/** `body` where a selector starts, or after the :host that was its leading `html`. */
const BODY = new RegExp(String.raw`(^|[{},;]|:host(?:\((?:[^()]|\([^()]*\))*\))?\s*>?)(\s*)body${CONDITIONS}(?=[^;{}]*\{)`, 'gi');

/** Quoted strings and comments: their text is never a selector. */
const OPAQUE = /"(?:[^"\\\n]|\\[^])*"?|'(?:[^'\\\n]|\\[^])*'?|\/\*[^]*?(?:\*\/|$)/g;

/** The CSS with every string's and comment's inside replaced by `_`, the same length, so positions match. */
function masked(css: string): string {
	return css.replace(OPAQUE, (m) => m[0] + '_'.repeat(Math.max(0, m.length - 2)) + (m.length > 1 ? m[m.length - 1] : ''));
}

/** `:host` with the conditions as they are in `css` (from `start` to `end`), or without any. */
function host(css: string, start: number, end: number): string {
	return start === end ? ':host' : `:host(${css.slice(start, end)})`;
}

/**
 * Replaces the matches of `re` found in the masked CSS, taking every piece of text from `css` itself.
 * `make` gets the match's start and the lengths of the groups before the subject (`lead`), of the subject
 * and of its conditions.
 */
function rewrite(css: string, re: RegExp, subject: number, make: (lead: string, conditions: [number, number]) => string): string {
	let out = '';
	let from = 0;
	for (const m of masked(css).matchAll(re)) {
		const groups = m.slice(1);
		const conditions = groups[groups.length - 1] ?? '';
		const leadLength = groups.slice(0, -1).reduce((n, g) => n + (g ?? '').length, 0);
		const start = m.index;
		const condStart = start + leadLength + subject;
		const end = start + m[0].length;
		out += css.slice(from, start) + make(css.slice(start, start + leadLength), [condStart, condStart + conditions.length]);
		from = end;
	}
	return out + css.slice(from);
}

export function hostCss(css: string, o: { theme?: boolean } = {}): string {
	let out = rewrite(css, ROOT, ':root'.length, (lead, [a, b]) => lead + host(css, a, b));
	if (o.theme !== true) return out;
	const withHtml = out;
	out = rewrite(withHtml, HTML, 'html'.length, (lead, [a, b]) => lead + host(withHtml, a, b));
	const withBody = out;
	return rewrite(withBody, BODY, 'body'.length, (lead, [a, b]) => `${lead}.osbase-cms-status-scope${withBody.slice(a, b)}`);
}
