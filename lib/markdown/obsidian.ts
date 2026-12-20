import type { Callout, Wikilink } from "@quartz-community/remark-obsidian";
import GithubSlugger from "github-slugger";
import type { Link as MdLink, Nodes, Parent, PhrasingContent, Root, RootContent } from "mdast";
import { SKIP, visit, type VisitorResult } from "unist-util-visit";
import { toUrl } from "@/lib/cms/paths";
import type { LinkRow } from "@/lib/cms/types";

// Turns the Obsidian nodes of @quartz-community/remark-obsidian into plain mdast that remark-rehype
// renders, and resolves every link to a vault note or file through the entry's cms_links rows:
//   [[Note]], [[Note#Heading|label]], [text](note.md) -> a link to the note's address (text only when
//     the reader may not read it); ![[image.png|alt]] -> a <cms-media> element for the media renderer;
//   callouts -> <aside>/<details>; ==highlight== -> <mark>; %%comments%% are dropped; #tags -> text.
// Links are matched by target and heading, in body order, the way the CMS extracted them.

const slugger = new GithubSlugger();
/** The anchor of a heading, as rehype-slug writes it. */
export const headingId = (heading: string) => {
  slugger.reset();
  return slugger.slug(heading);
};

type Options = { links: LinkRow[] };

export function remarkCmsObsidian({ links }: Options) {
  return (tree: Root) => {
    const unused = [...links].sort((a, b) => a.position - b.position);
    const definitions: RootContent[] = [];
    let inline = 0;
    const take = (kind: "link" | "embed", target: string, heading: string | null) => {
      const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
      const i = unused.findIndex(
        (l) => l.kind === kind && norm(l.target) === norm(target) && norm(l.heading) === norm(heading),
      );
      return i === -1 ? undefined : unused.splice(i, 1)[0];
    };
    const href = (row: LinkRow, heading: string | null) =>
      row.path ? toUrl(row.path) + (heading ? `#${headingId(heading)}` : "") : null;

    visit(
      tree as Nodes,
      (node: Nodes, index: number | undefined, parent: Parent | undefined): VisitorResult => {
        if (!parent || index === undefined) return;
        const replace = (...nodes: RootContent[]): VisitorResult => {
          parent.children.splice(index, 1, ...(nodes as typeof parent.children));
          return [SKIP, index + nodes.length] as [typeof SKIP, number];
        };

        switch (node.type) {
          case "wikilink": {
            const w = node as Wikilink;
            const heading = w.heading || null;
            const label = w.alias || (heading && !w.path ? heading : w.path || heading || "");
            if (w.embedded) {
              const row = take("embed", w.path, heading);
              if (row?.media) {
                return replace({
                  type: "paragraph",
                  children: [],
                  data: {
                    hName: "cms-media",
                    hProperties: { mediaKey: row.media, alt: w.alias || row.label || "" },
                  },
                } as unknown as RootContent);
              }
              const url = row && href(row, heading);
              return replace(url ? link(url, label) : text(label));
            }
            const row = take("link", w.path || "", heading);
            // a heading on the same page: [[#Heading]]
            if (!w.path && heading) return replace(link(`#${headingId(heading)}`, label));
            const url = row && href(row, heading);
            return replace(url ? link(url, label) : text(label));
          }
          case "link": {
            const url = node.url;
            if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("#")) return;
            // a markdown link to a vault file: resolved by the CMS like a wikilink
            const [target, heading = null] = decodeURI(url).split("#");
            const row = take("link", target, heading) ?? take("embed", target, heading);
            const resolved = row && href(row, heading);
            if (resolved) node.url = resolved;
            else return replace(...(node.children as RootContent[]));
            return;
          }
          case "callout": {
            const c = node as Callout;
            const [titleNode, ...body] = c.children as RootContent[];
            const titleChildren =
              titleNode && (titleNode as Parent).type === ("calloutTitle" as string)
                ? (titleNode as Parent).children
                : [];
            const title = titleChildren.length
              ? titleChildren
              : [text(c.calloutType.charAt(0).toUpperCase() + c.calloutType.slice(1))];
            const foldable = c.collapsed !== null;
            return replace({
              type: "blockquote",
              data: {
                hName: foldable ? "details" : "aside",
                hProperties: {
                  className: ["callout"],
                  dataCallout: c.calloutType,
                  open: c.collapsed === false || undefined,
                },
              },
              children: [
                {
                  type: "paragraph",
                  data: { hName: foldable ? "summary" : "p", hProperties: { className: ["callout-title"] } },
                  children: title as PhrasingContent[],
                },
                ...(titleNode && (titleNode as Parent).type === ("calloutTitle" as string)
                  ? body
                  : (c.children as RootContent[])),
              ],
            } as RootContent);
          }
          case "highlight" as string: {
            const n = node as unknown as Parent;
            n.data = { ...n.data, hName: "mark" };
            return;
          }
          case "comment" as string:
            parent.children.splice(index, 1);
            return [SKIP, index] as [typeof SKIP, number];
          // math is shown as code until a math renderer joins (MathML; docs/architecture.md, "Not built yet")
          case "inlineMath" as string:
            return replace({ type: "inlineCode", value: (node as unknown as { value: string }).value });
          case "math" as string:
            return replace({
              type: "code",
              lang: "math",
              value: (node as unknown as { value: string }).value,
            });
          // Obsidian's inline footnote ^[text]: a numbered footnote like [^1]
          case "footnote" as string: {
            const id = `inline-${++inline}`;
            definitions.push({
              type: "footnoteDefinition",
              identifier: id,
              label: id,
              children: [
                { type: "paragraph", children: (node as unknown as Parent).children as PhrasingContent[] },
              ],
            });
            return replace({ type: "footnoteReference", identifier: id, label: id });
          }
          case "tag" as string: {
            const value = (node as unknown as { value: string }).value;
            return replace(text(value.startsWith("#") ? value : `#${value}`));
          }
        }
      },
    );
    tree.children.push(...definitions);
  };
}

const text = (value: string): PhrasingContent => ({ type: "text", value });
const link = (url: string, label: string): MdLink => ({ type: "link", url, children: [text(label)] });
