// The h2 and h3 of an entry's body, for an on-page table of contents; ported from the starter's
// lib/markdown/headings.ts. The ids are rehype-slug's, from the same tree the body renders
// (src/markdown/pipeline.ts), so links to them hit the page's headings, duplicates included.
import type { Element, ElementContent, Root as Hast } from 'hast';

export type Heading = { depth: 2 | 3; text: string; id: string };

const textOf = (node: ElementContent): string => (node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(textOf).join('') : '');

/** The body's own h2 and h3, in order: none from callouts, lists or the footnotes section. */
export function headingsOf(tree: Hast): Heading[] {
	return tree.children.flatMap((node) => {
		if (node.type !== 'element' || (node.tagName !== 'h2' && node.tagName !== 'h3')) return [];
		const id = (node as Element).properties.id;
		if (typeof id !== 'string' || !id) return [];
		return [{ depth: node.tagName === 'h2' ? 2 : 3, text: textOf(node).trim(), id } satisfies Heading];
	});
}

const hasH1In = (nodes: readonly (ElementContent | Hast['children'][number])[]): boolean =>
	nodes.some((node) => node.type === 'element' && (node.tagName === 'h1' || hasH1In(node.children)));

/** Whether the body has an h1 of its own (`# …`, or one in its HTML), anywhere in it. */
export const hasH1 = (tree: Hast): boolean => hasH1In(tree.children);
