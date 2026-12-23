// A CMS image cropped to a fixed frame (cards, author pictures, a post's cover), ported from the
// starter's components/site/cover.tsx: the frame keeps its shape while the image loads and when it is
// missing. Cards and pictures without an image don't draw it at all (post-card.tsx, people.tsx); where
// it is drawn without an image it stays an empty raised well. Its corners are
// rounded-lg unless `className` rounds them itself (cx joins without merging, and in the built CSS
// rounded-lg comes after rounded-full, so both would leave an author's picture square).
import type { MediaRow } from '@/cms/schemas';
import { cx } from '@/lib/cx';
import { MediaImage } from './media-image';

export function Cover({ row, alt, lead = false, className }: { row: MediaRow | undefined; alt: string; lead?: boolean; className?: string }) {
	return (
		<div className={cx('relative overflow-hidden bg-raised', !/(^|\s)rounded-/.test(className ?? '') && 'rounded-lg', className ?? 'aspect-[3/2]')}>
			{row?.kind === 'image' && <MediaImage row={row} alt={alt} lead={lead} caption={false} className="size-full object-cover" />}
		</div>
	);
}
