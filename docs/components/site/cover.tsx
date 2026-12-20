import { MediaImage } from "@/components/media-image";
import { mediaUrl } from "@/lib/cms/media-url";
import type { MediaRow } from "@/lib/cms/types";
import { cn } from "@/lib/utils";

// A CMS image cropped to a fixed frame (cards, author pictures, a post's cover): the frame keeps its
// shape while the image loads and when the image is missing, so grids stay even. Without an image (or a
// URL a browser can load), the frame stays an empty raised well.
export function Cover({
  row,
  alt,
  sizes,
  lead = false,
  className,
}: {
  row: MediaRow | undefined;
  alt: string;
  /** the image's rendered width, as next/image sizes */
  sizes: string;
  lead?: boolean;
  /** the frame: aspect ratio, radius (default: 3:2, the theme's radius) */
  className?: string;
}) {
  const url = row && row.kind === "image" ? mediaUrl(row) : null;
  return (
    <div className={cn("relative aspect-[3/2] overflow-hidden rounded-lg bg-raised", className)}>
      {url && row?.width && row.height ? (
        <MediaImage
          media={{ url, width: row.width, height: row.height, alt, mimeType: row.mime ?? undefined }}
          sizes={sizes}
          lead={lead}
          className="size-full object-cover"
        />
      ) : url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} loading={lead ? "eager" : "lazy"} className="size-full object-cover" />
      ) : null}
    </div>
  );
}
