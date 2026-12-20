import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LinkRow } from "@/lib/cms/types";
import { renderMarkdown } from "./render";

const link = (row: Partial<LinkRow>): LinkRow => ({
  source: "/en/a",
  kind: "link",
  position: 1,
  target: null,
  heading: null,
  label: null,
  size: null,
  path: null,
  media: null,
  url: null,
  ...row,
});
const labels = { footnotes: "Footnotes", backToContent: "Back to content" };
const html = async (body: string, links: LinkRow[] = []) =>
  renderToStaticMarkup(
    <>
      {await renderMarkdown(body, {
        links,
        labels,
        components: {
          "cms-media": (p: { mediaKey?: string; alt?: string }) => (
            <figure data-key={p.mediaKey} title={p.alt} />
          ),
        } as never,
      })}
    </>,
  );

describe("renderMarkdown", () => {
  it("links wikilinks to the CMS address, with heading and label", async () => {
    const out = await html("See [[Guide]] and [[Install#On Linux|the Linux steps]].", [
      link({ position: 1, target: "Guide", path: "/en/guide" }),
      link({ position: 2, target: "Install", heading: "On Linux", path: "/en/guide/install" }),
    ]);
    expect(out).toContain('<a href="/en/guide/">Guide</a>');
    expect(out).toContain('<a href="/en/guide/install/#on-linux">the Linux steps</a>');
  });

  it("shows a link the reader may not follow as text", async () => {
    const out = await html("A [[Secret note]].", [link({ target: "Secret note", path: null })]);
    expect(out).toContain("A Secret note.");
    expect(out).not.toContain("<a");
  });

  it("resolves markdown links to vault notes and leaves URLs alone", async () => {
    const out = await html("[a](Some%20note.md) and [b](https://example.org)", [
      link({ target: "Some note.md", path: "/en/some-note" }),
    ]);
    expect(out).toContain('<a href="/en/some-note/">a</a>');
    expect(out).toContain('<a href="https://example.org">b</a>');
  });

  it("turns image embeds into media elements with their alt text", async () => {
    const out = await html("![[photo.png|A photo]]", [
      link({ kind: "embed", target: "photo.png", media: "k/photo.png", label: "A photo" }),
    ]);
    expect(out).toContain('<figure data-key="k/photo.png" title="A photo"></figure>');
  });

  it("renders callouts, foldable ones as details", async () => {
    const out = await html("> [!note] Read this\n> Body\n\n> [!tip]- Folded\n> Hidden");
    expect(out).toMatch(
      /<aside class="callout" data-callout="note">\s*<p class="callout-title">Read this<\/p>/,
    );
    expect(out).toMatch(
      /<details class="callout" data-callout="tip">\s*<summary class="callout-title">Folded<\/summary>/,
    );
  });

  it("highlights, drops comments, keeps tables and highlights code", async () => {
    const out = await html(
      "==marked== %%hidden%%\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```sql\nselect 1;\n```",
    );
    expect(out).toContain("<mark>marked</mark>");
    expect(out).not.toContain("hidden");
    expect(out).toContain("<table>");
    expect(out).toMatch(/<pre class="shiki[^"]*"/);
    expect(out).toContain("--shiki-dark");
  });

  it("gives headings anchors and inline footnotes numbers", async () => {
    const out = await html("## A heading\n\nText^[a note].");
    expect(out).toContain('<h2 id="a-heading">');
    expect(out).toContain("Footnotes");
  });
});
