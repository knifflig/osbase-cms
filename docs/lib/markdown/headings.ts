import remarkObsidian from "@quartz-community/remark-obsidian";
import type { Element, ElementContent, Root as Hast } from "hast";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import type { LinkRow } from "@/lib/cms/types";
import { remarkCmsObsidian } from "./obsidian";

// The h2 and h3 of an entry's body, for an on-page table of contents. The ids are rehype-slug's, from
// the same steps as lib/markdown/hast.ts (without code highlighting), so links to them hit the page's
// headings, duplicates included (`setup`, `setup-1`).

export type Heading = { depth: 2 | 3; text: string; id: string };

const textOf = (node: ElementContent): string =>
  node.type === "text" ? node.value : node.type === "element" ? node.children.map(textOf).join("") : "";

/**
 * The h2 and h3 of a hast tree (lib/markdown/hast.ts, rehype-slug's ids), in order. Only the body's own
 * headings: none from callouts, lists or the footnotes section.
 */
export function headingsOf(tree: Hast): Heading[] {
  return tree.children.flatMap((node) => {
    if (node.type !== "element" || (node.tagName !== "h2" && node.tagName !== "h3")) return [];
    const id = (node as Element).properties.id;
    if (typeof id !== "string" || !id) return [];
    return [{ depth: node.tagName === "h2" ? 2 : 3, text: textOf(node).trim(), id } satisfies Heading];
  });
}

/**
 * The h2 and h3 of a markdown body. Pass the entry's cms_links rows where a heading embeds a file
 * (`## Logo ![[logo.png]]`): the page renders that as an image, not as text.
 */
export function headings(body: string, links: LinkRow[] = []): Heading[] {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkObsidian)
    .use(remarkCmsObsidian, { links })
    .use(remarkRehype)
    .use(rehypeSlug);
  return headingsOf(processor.runSync(processor.parse(body), body) as Hast);
}
