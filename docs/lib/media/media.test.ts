import { rgbaToThumbHash } from "thumbhash";
import { afterEach, describe, expect, it, vi } from "vitest";
import cmsLoader from "./cms-loader";
import { measure } from "./dimensions";
import { cmsMediaBase, encodeKey } from "./media-base";
import { thumbhashDataUrl } from "./placeholder";

const base = "https://s.example/functions/v1/cms-media";

/** The first bytes of a PNG: signature and IHDR, enough for its size. */
function pngHead(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes.set([8, 6, 0, 0, 0], 24);
  return bytes;
}

describe("cmsMediaBase", () => {
  it("defaults to the function on the Supabase project, or takes NEXT_PUBLIC_CMS_MEDIA_URL", () => {
    expect(cmsMediaBase({ NEXT_PUBLIC_SUPABASE_URL: "https://s.example/" })).toBe(base);
    expect(
      cmsMediaBase({
        NEXT_PUBLIC_SUPABASE_URL: "https://s.example",
        NEXT_PUBLIC_CMS_MEDIA_URL: "https://media.example/cms-media/",
      }),
    ).toBe("https://media.example/cms-media");
    expect(cmsMediaBase({})).toBeNull();
  });

  it("escapes a key's segments but keeps its slashes", () => {
    expect(encodeKey("a b/c#d.png")).toBe("a%20b/c%23d.png");
  });
});

describe("cmsLoader", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("asks the media function for each width", () => {
    vi.stubEnv("CMS_MEDIA_URL", base);
    expect(cmsLoader({ src: `${base}/a/b.png`, width: 640 })).toBe(`${base}/a/b.png?w=640`);
  });

  it("leaves other images alone", () => {
    vi.stubEnv("CMS_MEDIA_URL", base);
    expect(cmsLoader({ src: "/logo.svg", width: 640 })).toBe("/logo.svg");
    vi.stubEnv("CMS_MEDIA_URL", "");
    expect(cmsLoader({ src: `${base}/a.png`, width: 640 })).toBe(`${base}/a.png`);
  });
});

describe("measure", () => {
  it("reads the size from the first bytes, with a Range request", async () => {
    const fetchImpl = vi.fn(async () => new Response(pngHead(400, 300), { status: 206 }));
    expect(await measure(`${base}/m1.png`, fetchImpl as never)).toEqual({ width: 400, height: 300 });
    expect(fetchImpl.mock.calls[0]).toMatchObject([
      `${base}/m1.png`,
      { headers: { Range: "bytes=0-65535" } },
    ]);
    // remembered
    await measure(`${base}/m1.png`, fetchImpl as never);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("is null when the file cannot be read or is no image, and tries again later", async () => {
    const missing = vi.fn(async () => new Response("not found", { status: 404 }));
    expect(await measure(`${base}/m2.png`, missing as never)).toBeNull();
    await measure(`${base}/m2.png`, missing as never);
    expect(missing).toHaveBeenCalledTimes(2);
    const text = vi.fn(async () => new Response("hello"));
    expect(await measure(`${base}/m3.png`, text as never)).toBeNull();
  });
});

describe("thumbhashDataUrl", () => {
  it("turns a ThumbHash into a PNG data URL", () => {
    const pixels = new Uint8Array(4 * 4 * 4).fill(200);
    const hash = btoa(String.fromCharCode(...rgbaToThumbHash(4, 4, pixels)));
    expect(thumbhashDataUrl(hash)).toMatch(/^data:image\/png;base64,/);
  });

  it("is undefined without a usable hash", () => {
    expect(thumbhashDataUrl(undefined)).toBeUndefined();
    expect(thumbhashDataUrl("%%%")).toBeUndefined();
  });
});
