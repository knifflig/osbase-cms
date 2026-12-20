import { imageSize } from "image-size";

export type Size = { width: number; height: number };

// An image's intrinsic size, which next/image needs against layout shift, when the CMS has none: the first
// 64 KB of the file (a Range request) are enough for the headers of PNG, JPEG, WebP, AVIF, GIF and SVG.
// Remembered per URL while the process runs; in server mode the CMS reads around it are cached too.
// Server code and scripts only (scripts/cms-snapshot.mts records the sizes in fixtures).
const sizes = new Map<string, Promise<Size | null>>();

export function measure(url: string, fetchImpl: typeof fetch = fetch): Promise<Size | null> {
  let size = sizes.get(url);
  if (!size) {
    size = read(url, fetchImpl);
    sizes.set(url, size);
    // a failed read is tried again next time
    void size.then((s) => s || sizes.delete(url));
  }
  return size;
}

async function read(url: string, fetchImpl: typeof fetch): Promise<Size | null> {
  try {
    const response = await fetchImpl(url, {
      headers: { Range: "bytes=0-65535" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const { width, height, orientation } = imageSize(new Uint8Array(await response.arrayBuffer()));
    if (!width || !height) return null;
    // EXIF orientations 5 to 8 turn the picture by 90 degrees
    return orientation && orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return null;
  }
}
