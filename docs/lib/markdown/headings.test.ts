import { describe, expect, it } from "vitest";
import { markdownToHast } from "./hast";
import { headings, headingsOf } from "./headings";

const labels = { footnotes: "Footnotes", backToContent: "Back" };

describe("headings", () => {
  const body = [
    "# Title",
    "## Setup",
    "Text with a note.[^1]",
    "### Install *it* `now`",
    "## Setup",
    "#### Too deep",
    "## [[Other note|Linked]] heading",
    "> [!note] Callout",
    "> ## Setup",
    "## Setup",
    "[^1]: A footnote.",
  ].join("\n\n");

  it("lists h2 and h3 with rehype-slug's ids, duplicates numbered", () => {
    expect(headings(body)).toEqual([
      { depth: 2, text: "Setup", id: "setup" },
      { depth: 3, text: "Install it now", id: "install-it-now" },
      { depth: 2, text: "Setup", id: "setup-1" },
      { depth: 2, text: "Linked heading", id: "linked-heading" },
      { depth: 2, text: "Setup", id: "setup-3" },
    ]);
  });

  it("gives the ids of the rendered page", async () => {
    const page = headingsOf(await markdownToHast(body, [], labels));
    expect(headings(body)).toEqual(page);
  });

  it("is empty for a body without headings", () => {
    expect(headings("Just text.")).toEqual([]);
  });
});
