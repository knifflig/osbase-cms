import { getTranslations } from "next-intl/server";
import { MediaImage } from "@/components/media-image";
import { mediaUrl } from "@/lib/cms/media-url";
import type { MediaRow } from "@/lib/cms/types";

// A CMS file in a page: an image with its intrinsic size through MediaImage; without a size a plain
// image; without a URL a browser can load (no media function) the alt text in its place.
export async function CmsMedia({
  row,
  alt,
  lead = false,
}: {
  row: MediaRow | undefined;
  alt?: string;
  lead?: boolean;
}) {
  const text = alt || row?.alt || "";
  const url = row ? mediaUrl(row) : null;
  if (!row || !url || row.kind !== "image") {
    const t = await getTranslations("Entry");
    return text ? (
      <span className="block text-sm text-muted-foreground italic">
        {t("imageUnavailable", { alt: text })}
      </span>
    ) : null;
  }
  const media = {
    url,
    alt: text,
    mimeType: row.mime ?? undefined,
    caption: row.caption ?? undefined,
    credit: row.credit ?? undefined,
  };
  if (row.width && row.height)
    return <MediaImage media={{ ...media, width: row.width, height: row.height }} lead={lead} />;
  return (
    <figure className="space-y-2">
      {/* no intrinsic size (not in the CMS, and not measurable): next/image needs one */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={text} loading={lead ? "eager" : "lazy"} className="h-auto max-w-full rounded-lg" />
      {(media.caption || media.credit) && (
        <figcaption className="text-sm text-muted-foreground">
          {media.caption} {media.credit && <small className="text-xs">{media.credit}</small>}
        </figcaption>
      )}
    </figure>
  );
}
