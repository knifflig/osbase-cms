import "server-only";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import type { ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { markdown } from "@/lib/cms/cache";
import type { LinkRow } from "@/lib/cms/types";
import type { MarkdownLabels } from "./hast";

export type { MarkdownLabels };

// Obsidian markdown from the CMS to React elements, on the server or at build time: the parsed tree
// (lib/markdown/hast.ts) is cached in server mode, the elements are made per render with the page's
// components (links, media). No markdown code reaches the browser.
export async function renderMarkdown(
  body: string,
  {
    links,
    components,
    labels,
  }: { links: LinkRow[]; components: Partial<Components>; labels: MarkdownLabels },
): Promise<ReactNode> {
  const tree = await markdown(body, links, labels);
  return toJsxRuntime(tree, { Fragment, jsx, jsxs, components, passKeys: true });
}
