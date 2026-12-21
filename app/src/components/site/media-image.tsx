// A CMS image (ported from the starter's docs/components/media-image.tsx, without next/image): its
// intrinsic width and height from cms_media against layout shift, a signed URL (src/media/signer.ts), and
// <figure>/<figcaption> when it has a caption or credit. `lead` is the one image at the top of a page
// (fetchpriority high, eager); every other loads lazily. Until its URL is signed the image keeps its box.
import type { CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import type { MediaRow } from '@/cms/schemas';
import { cx } from '@/lib/cx';
import { useMediaUrl } from '@/media/signer';

export function MediaImage({ row, alt, lead = false, className, caption = true }: { row: MediaRow; alt: string; lead?: boolean; className?: string; caption?: boolean }) {
	const t = useTranslations('Entry');
	const url = useMediaUrl(row);
	const size = row.width && row.height ? { width: row.width, height: row.height } : null;
	const classes = className ?? 'h-auto max-w-full rounded-lg';
	if (url === null) return alt ? <span className="block text-sm text-muted-foreground italic">{t('imageUnavailable', { alt })}</span> : null;
	const box: CSSProperties | undefined = size ? { aspectRatio: `${size.width} / ${size.height}` } : undefined;
	const image =
		url === undefined ? (
			<span role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true} data-media-pending="" style={box} className={cx('block w-full bg-raised', size ? '' : 'h-48', classes)} />
		) : (
			<img
				src={url}
				alt={alt}
				{...size}
				loading={lead ? 'eager' : 'lazy'}
				decoding="async"
				{...(lead && { fetchPriority: 'high' as const })}
				className={classes}
			/>
		);
	if (!caption || (!row.caption && !row.credit)) return image;
	return (
		<figure className="space-y-2">
			{image}
			<figcaption className="text-sm text-muted-foreground">
				{row.caption}
				{row.credit && <small className="ms-2 text-xs">{row.credit}</small>}
			</figcaption>
		</figure>
	);
}
