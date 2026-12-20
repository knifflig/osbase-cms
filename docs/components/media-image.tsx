import Image from "next/image";
import { thumbhashDataUrl } from "@/lib/media/placeholder";

/** An image as the CMS will deliver it (fields agreed for the content layer; docs/development.md). */
export type Media = {
  url: string;
  width: number;
  height: number;
  mimeType?: string;
  /** "" for a purely decorative image */
  alt: string;
  caption?: string;
  credit?: string;
  creditUrl?: string;
  thumbhash?: string;
};

// An image in the reading column: intrinsic size against layout shift, srcset/sizes from next/image,
// a blurred preview, and <figure>/<figcaption> when there is a caption or credit. `lead` is the one
// image at the top of a page (preloaded, high priority); all others load lazily.
export function MediaImage({
  media,
  lead = false,
  sizes = "(min-width: 48rem) 70ch, 100vw",
  className,
}: {
  media: Media;
  lead?: boolean;
  sizes?: string;
  className?: string;
}) {
  const blur = thumbhashDataUrl(media.thumbhash);
  // widths come from the media function (lib/media/cms-loader.ts); vector and animated images, and images
  // from anywhere else, are served as they are
  const base = process.env.CMS_MEDIA_URL;
  const unoptimized =
    media.mimeType === "image/svg+xml" ||
    media.mimeType === "image/gif" ||
    !base ||
    !media.url.startsWith(`${base}/`);
  const image = (
    <Image
      src={media.url}
      width={media.width}
      height={media.height}
      alt={media.alt}
      sizes={sizes}
      unoptimized={unoptimized}
      {...(blur && { placeholder: "blur" as const, blurDataURL: blur })}
      {...(lead && { preload: true, fetchPriority: "high" as const })}
      className={className ?? "h-auto max-w-full rounded-lg"}
    />
  );
  if (!media.caption && !media.credit) return image;
  return (
    <figure className="space-y-2">
      {image}
      <figcaption className="text-sm text-muted-foreground">
        {media.caption}
        {media.credit && (
          <small className="ms-2 text-xs">
            {media.creditUrl ? (
              <a href={media.creditUrl} className="underline underline-offset-2">
                {media.credit}
              </a>
            ) : (
              media.credit
            )}
          </small>
        )}
      </figcaption>
    </figure>
  );
}
