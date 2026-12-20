import remarkObsidian from "@quartz-community/remark-obsidian";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import type { Root as Hast } from "hast";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createHighlighter, type Highlighter } from "shiki";
import { unified } from "unified";
import type { LinkRow } from "@/lib/cms/types";
import { remarkCmsObsidian } from "./obsidian";

// Obsidian markdown from the CMS (cms_entries.body) to a hast tree, on the server or at build time.
// Raw HTML in notes is dropped (remark-rehype's default).
// Code is highlighted by Shiki with a light and a dark theme as CSS variables (app/globals.css).

const languages = [
  "bash",
  "css",
  "diff",
  "html",
  "javascript",
  "json",
  "jsx",
  "markdown",
  "python",
  "shell",
  "sql",
  "toml",
  "tsx",
  "typescript",
  "yaml",
];
let highlighter: Promise<Highlighter> | undefined;
const getHighlighter = () =>
  (highlighter ??= createHighlighter({
    themes: ["github-light-high-contrast", "github-dark-high-contrast"],
    langs: languages,
  }));

export type MarkdownLabels = { footnotes: string; backToContent: string };

/** The body as a hast tree (plain data, so server mode can cache it: lib/cms/cache.server.ts). */
export async function markdownToHast(body: string, links: LinkRow[], labels: MarkdownLabels): Promise<Hast> {
  const shiki = await getHighlighter();
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkObsidian)
    .use(remarkCmsObsidian, { links })
    .use(remarkRehype, { footnoteLabel: labels.footnotes, footnoteBackLabel: labels.backToContent })
    .use(rehypeSlug)
    .use(rehypeShikiFromHighlighter, shiki, {
      themes: { light: "github-light-high-contrast", dark: "github-dark-high-contrast" },
      defaultColor: false,
      fallbackLanguage: "text",
    });
  return (await processor.run(processor.parse(body), body)) as Hast;
}
