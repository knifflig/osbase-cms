// The title block of a page on the page grid, in the content column every page shares (from lg up,
// columns 3–12); ported from the starter's components/site/page-header.tsx.
// A page that may have a cover (a listing, a category, an author, a post) gets it in a fixed square slot
// left of the title and description (`cover`: the row, or null for none). The title's top never depends
// on the cover: the slot is no taller than the title and description boxes. Without a cover there is no
// slot at all (no empty placeholder). Between such pages (a blog's "All" and a category, a post with a
// cover and one without) the change animates: the slot fades and grows in, the text slides aside and
// fades in (transforms and opacity only, so nothing counts as a layout shift; not with
// prefers-reduced-motion). The pages are separate mounts, so the state of the route on screen is kept
// here and handed on at every route change: a block animates only from the route right before it (a page
// without a slot in between, or no title block at all, means no animation).
import { use, useEffect, useState, type ReactNode } from 'react';
import { RouterContext } from '@/router/context';
import type { Router } from '@/router/router';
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

// whether the route on screen has a slot with a cover (null: no slot, or no title block), and the route before it
let shown: boolean | null = null;
let before: boolean | null = null;
let watched: { router: Router; path: string } | undefined;

/** Hands the route's cover state on at each change of address (not of the anchor or the query). */
function watch(router: Router | null): void {
	if (!router || watched?.router === router) return;
	const w = { router, path: router.location().path };
	watched = w;
	router.subscribe(() => {
		const path = router.location().path;
		if (watched !== w || path === w.path) return;
		w.path = path;
		before = shown;
		shown = null;
	});
}

/** The title and description, with the cover slot when `cover` is given (see the head of this file). */
export function TitleBlock({ title, description, size = 'page', badge, cover, className }: Props & { className?: string }) {
	const slotted = cover !== undefined;
	const has = !!cover;
	const router = use(RouterContext);
	// where this block comes from: set once, on mount, and only when it differs from the route before
	const [from] = useState(() => {
		watch(router);
		return slotted && before !== null && before !== has ? (before ? 'cover' : 'empty') : undefined;
	});
	useEffect(() => {
		shown = slotted ? has : null;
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
