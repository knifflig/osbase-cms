// Obsidian markdown from the CMS (cms_entries.body) to a hast tree, in the browser; ported from the
// starter's docs/lib/markdown/hast.ts without Shiki and with its own Obsidian syntax (src/markdown/obsidian.ts
// says why), which highlights code blocks later and only when a
// page has some (src/markdown/highlight.ts). Raw HTML in notes is dropped (remark-rehype's default, no
// rehype-raw), so nothing a note says can run as script; the tree becomes React elements
// (src/markdown/body.tsx), never an HTML string.
import type { Root as Hast } from 'hast';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import type { LinkRow } from '@/cms/schemas';
import { stripComments } from './comments';
import { remarkCmsObsidian } from './obsidian';

export type MarkdownLabels = { footnotes: string; backToContent: string };

/** The body as a hast tree; links to notes resolved through the entry's cms_links rows. */
export function parse(body: string, links: readonly LinkRow[], labels: MarkdownLabels): Hast {
	const processor = unified()
		.use(remarkParse)
		.use(remarkGfm)
		.use(remarkCmsObsidian, { links: [...links] })
		.use(remarkRehype, { footnoteLabel: labels.footnotes, footnoteBackLabel: labels.backToContent })
		.use(rehypeSlug);
	const markdown = stripComments(body);
	return processor.runSync(processor.parse(markdown), markdown) as Hast;
}
