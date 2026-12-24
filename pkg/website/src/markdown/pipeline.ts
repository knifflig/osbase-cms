// Obsidian markdown from the CMS (cms_entries.body) to a hast tree, in the browser; ported from the
// starter's lib/markdown/hast.ts without Shiki and with its own Obsidian syntax (src/markdown/obsidian.ts
// says why), which highlights code blocks later and only when a
// page has some (src/markdown/highlight.ts). Raw HTML in notes is kept only when the caller passes the
// HTML plugins (src/markdown/html.ts, its own chunk, loaded only for a body with HTML): rehype-raw, then
// rehype-sanitize with an allowlist, so nothing a note says can run as script. Without them it is
// dropped (remark-rehype's default). The tree becomes React elements (src/markdown/body.tsx), never an
// HTML string.
import type { Root as Hast } from 'hast';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified, type PluggableList } from 'unified';
import type { LinkRow } from '@/cms/schemas';
import { stripComments } from './comments';
import { remarkCmsObsidian } from './obsidian';

export type MarkdownLabels = { footnotes: string; backToContent: string };

// an HTML tag (<div …>, </span>, <br/>) or comment; an autolink (<https://…>) is none
const HTML = /<\/?[a-z][a-z0-9-]*(?=[\s/>])|<!--/i;

/** Whether a body may contain HTML (then the entry view loads the HTML plugins first). */
export const hasHtml = (body: string): boolean => HTML.test(body);

/**
 * The body as a hast tree; links to notes resolved through the entry's cms_links rows. `html`: the
 * plugins that keep the body's HTML (src/markdown/html.ts htmlPlugins); without them it is dropped.
 */
export function parse(body: string, links: readonly LinkRow[], labels: MarkdownLabels, html?: PluggableList): Hast {
	const processor = unified()
		.use(remarkParse)
		.use(remarkGfm)
		.use(remarkCmsObsidian, { links: [...links] })
		.use(remarkRehype, { footnoteLabel: labels.footnotes, footnoteBackLabel: labels.backToContent, allowDangerousHtml: !!html })
		.use(html ?? [])
		.use(rehypeSlug);
	const markdown = stripComments(body);
	return processor.runSync(processor.parse(markdown), markdown) as Hast;
}
