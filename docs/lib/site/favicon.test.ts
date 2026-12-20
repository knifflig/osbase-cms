import { describe, expect, it, vi } from "vitest";
import { emojiFavicon, faviconHref } from "./favicon";

const decode = (href: string | null) => decodeURIComponent(href!.replace("data:image/svg+xml,", ""));

describe("faviconHref", () => {
  const file = vi.fn(async (key: string) => `https://media.test/${key}`);

  it("gives nothing without a value", async () => {
    expect(await faviconHref(null, file)).toBeNull();
    expect(await faviconHref("  ", file)).toBeNull();
  });

  it("passes a URL through and resolves a file through cms_media", async () => {
    expect(await faviconHref("https://example.org/i.png", file)).toBe("https://example.org/i.png");
    expect(await faviconHref("site/abc/aWNvbi5zdmc.svg", file)).toBe(
      "https://media.test/site/abc/aWNvbi5zdmc.svg",
    );
  });

  it("draws an emoji as SVG text", async () => {
    expect(decode(await faviconHref("📝", file))).toContain(">📝</text>");
    expect(decode(emojiFavicon('<"&>'))).toContain("&#60;&#34;&#38;&#62;");
  });

  it("draws a Lucide icon from its node list, and gives nothing for an unknown name", async () => {
    const svg = decode(await faviconHref("globe", file));
    expect(svg).toMatch(/^<svg [^>]*stroke-width="2"/);
    expect(svg).toContain('<circle cx="12" cy="12" r="10"/>');
    expect(svg).not.toContain("key=");
    expect(await faviconHref("no-such-icon-name", file)).toBeNull();
  });
});
