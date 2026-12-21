// A CMS image cropped to a fixed frame (cards, author pictures, a post's cover), ported from the
// starter's docs/components/site/cover.tsx: the frame keeps its shape while the image loads and when it is
// missing, so grids stay even. Without an image the frame stays an empty raised well.
import type { MediaRow } from '@/cms/schemas';
import { cx } from '@/lib/cx';
import { MediaImage } from './media-image';

export function Cover({ row, alt, lead = false, className }: { row: MediaRow | undefined; alt: string; lead?: boolean; className?: string }) {
	return (
		<div className={cx('relative overflow-hidden rounded-lg bg-raised', className ?? 'aspect-[3/2]')}>
			{row?.kind === 'image' && <MediaImage row={row} alt={alt} lead={lead} caption={false} className="size-full object-cover" />}
		</div>
	);
}
