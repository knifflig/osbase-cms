// The title block of a page on the page grid, in the content column every page shares (from lg up,
// columns 3–12); ported from the starter's components/site/page-header.tsx.
// A page that may have a cover (a listing, a category, an author, a post) gets it in a fixed square slot
// left of the title and description (`cover`: the row, or null for none). The title's top never depends
// on the cover: the slot is no taller than the title and description boxes. Between such pages (a blog's
// "All" and a category, a post with a cover and one without) the change animates: the slot fades and
// grows in, the text slides aside (transforms only, so nothing counts as a layout shift; not with
// prefers-reduced-motion). The pages are separate mounts, so the last block's state is kept here.
import { useEffect, useState, type ReactNode } from 'react';
import type { MediaRow } from '@/cms/schemas';
import { cx } from '@/lib/cx';
import { Cover } from './cover';
import { FitDescription, FitTitle } from './fit-text';
import type { TitleBadge } from './status-badge';

export type HeaderCover = { row: MediaRow | undefined; alt: string; round?: boolean } | null;

type Props = {
	title: string | null;
	description?: string | null;
	size?: 'display' | 'page';
	/** after the title: the page's publishing status */
	badge?: TitleBadge;
	/** a slot left of the title for the page's cover (null: none); undefined: no slot at all */
	cover?: HeaderCover;
};

export function PageHeader({ children, ...props }: Props & { children?: ReactNode }) {
	return (
		<header className="page-grid gap-y-2 pt-(--space-title) pb-4">
			{children && <div className="lg:col-start-3 lg:col-end-13">{children}</div>}
			<TitleBlock {...props} className="lg:col-start-3 lg:col-end-13" />
		</header>
	);
}

// whether the last title block with a slot had a cover (null: none yet on this visit)
let lastCover: boolean | null = null;

/** The title and description, with the cover slot when `cover` is given (see the head of this file). */
export function TitleBlock({ title, description, size = 'page', badge, cover, className }: Props & { className?: string }) {
	const slotted = cover !== undefined;
	const has = !!cover;
	// where this block comes from: set once, on mount, and only when it differs from the last one
	const [from] = useState(() => (slotted && lastCover !== null && lastCover !== has ? (lastCover ? 'cover' : 'empty') : undefined));
	useEffect(() => {
		lastCover = slotted ? has : null;
	}, [slotted, has]);
	const text = (
		<>
			<FitTitle text={title ?? ''} size={size} badge={badge} className="lg:me-[calc(100%/10)]" />
			<FitDescription text={description} />
		</>
	);
	if (!slotted) return <div className={cx('space-y-2', className)}>{text}</div>;
	return (
		<div data-cover-block={has ? 'cover' : 'empty'} data-from={from} className={cx('cover-block flex items-start', className)}>
			{cover && (
				<div className="cover-slot">
					<Cover row={cover.row} alt={cover.alt} lead className={cx('size-full', cover.round ? 'rounded-full' : 'rounded-lg')} />
				</div>
			)}
			<div className="cover-text min-w-0 flex-1 space-y-2">{text}</div>
		</div>
	);
}
