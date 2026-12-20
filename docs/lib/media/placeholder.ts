import { thumbHashToDataURL } from "thumbhash";

// The blurred preview while an image loads: a ThumbHash (about 25 bytes, base64) that the CMS stores per
// image, turned into a tiny PNG data URL on the server. No JS reaches the browser.
export function thumbhashDataUrl(hash: string | undefined): string | undefined {
  if (!hash) return undefined;
  try {
    return thumbHashToDataURL(Uint8Array.from(atob(hash), (c) => c.charCodeAt(0)));
  } catch {
    return undefined;
  }
}
