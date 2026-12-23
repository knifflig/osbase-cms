'use no memo';
// What the main area shows while a page's view or answer is on its way: grey blocks in the shape of the
// page that comes (src/cms/shapes.ts), laid out on the same grid with the same title and description
// boxes as the views (src/components/site/fit-text.tsx, page-header.tsx, src/views/entry.tsx), so the page
// takes their place without moving what is around it. Decoration only (aria-hidden); the main area is
// marked busy meanwhile.
import type { Shape } from '@/cms/shapes';
import { cx } from '@/lib/cx';

const block = 'rounded-md bg-muted motion-safe:animate-pulse';
// the boxes of FitTitle (size page) and FitDescription
const titleBox = 'h-[calc(2*1.15*var(--text-lg))]';
const descriptionBox = 'h-[calc(3*1.35*var(--text-sm))] max-w-(--measure)';

function Lines({ n = 6, className }: { n?: number; className?: string }) {
	return (
		<div className={cx('max-w-(--measure) space-y-3', className)}>
			{Array.from({ length: n }, (_, i) => (
				<div key={i} className={cx(block, 'h-4', i % 3 === 2 ? 'w-4/6' : 'w-full')} />
			))}
		</div>
	);
}

/**
 * The fallback of a lazy chunk that draws nothing while it loads (a banner, a message, the logo): an
 * empty mark, so that a published page does not take its render as settled before the chunk is in
 * (src/app/reveal.ts), and no frame after the reveal fills an empty slot.
 */
export function ChunkPending() {
	return <span hidden data-chunk-pending="" />;
}

/** A body's lines, for a part of a view that waits for a read of its own. */
export function BodySkeleton() {
	return (
		<div aria-hidden="true" data-skeleton="body">
			<Lines />
		</div>
	);
}

function Header() {
	return (
		<div className="page-grid gap-y-2 pt-(--space-title) pb-4">
			<div className={cx(block, titleBox, 'w-2/3 lg:col-start-3 lg:col-end-12')} />
			<div className={cx(block, descriptionBox, 'opacity-60 lg:col-start-3 lg:col-end-10')} />
		</div>
	);
}

function Cards() {
	return (
		<div className="page-grid">
			<div className="grid gap-x-(--grid-gap) gap-y-12 sm:grid-cols-2 lg:col-start-3 lg:col-end-13 lg:grid-cols-3">
				{[0, 1, 2].map((i) => (
					<div key={i} className="space-y-4">
						<div className={cx(block, 'aspect-[3/2] rounded-lg')} />
						<div className={cx(block, 'h-4 w-1/3')} />
						<div className={cx(block, 'h-5 w-3/4')} />
					</div>
				))}
			</div>
		</div>
	);
}

/** `untitled`: a page of a site whose pages show no title block (cms_site.show_titles). */
export function PageSkeleton({ shape, untitled = false }: { shape: Shape; untitled?: boolean }) {
	let body;
	if (shape === 'post')
		body = (
			<div className="page-grid gap-y-2 pt-(--space-title)">
				<div className={cx(block, titleBox, 'w-2/3 lg:col-start-3 lg:col-end-12')} />
				<div className={cx(block, descriptionBox, 'opacity-60 lg:col-start-3 lg:col-end-10')} />
				<div className={cx(block, 'mt-4 aspect-[16/9] rounded-lg lg:col-start-3 lg:col-end-13 lg:aspect-[2/1]')} />
				<Lines className="pt-4 lg:col-start-3 lg:col-end-10" />
			</div>
		);
	else if (shape === 'listing')
		body = (
			<>
				<Header />
				<Cards />
			</>
		);
	else if (shape === 'book')
		body = (
			<div className="page-grid gap-y-8 pt-[calc(var(--space-title)-1.5rem)]">
				<div className="hidden space-y-3 lg:col-span-3 lg:block xl:col-span-2">
					<Lines n={8} />
				</div>
				<div className="min-w-0 space-y-4 lg:col-start-4 lg:col-end-13 xl:col-start-3 xl:col-end-10">
					<div className="h-5" />
					<div className={cx(block, titleBox, 'w-2/3')} />
					<div className={cx(block, descriptionBox, 'opacity-60')} />
					<Lines />
				</div>
			</div>
		);
	// a page not known yet: when the site's pages show no title block, as an untitled page (a cold load
	// of one must not draw a title that then goes)
	else if (shape === 'generic' && !untitled)
		body = (
			<div className="page-width py-(--space-title)">
				<div className={cx(block, 'h-4 w-24')} />
				<div className={cx(block, 'mt-4 h-10 w-2/3')} />
				<Lines n={3} className="mt-6" />
			</div>
		);
	else
		body = (
			<>
				{(shape === 'page' || shape === 'generic') && untitled ? <div className="pt-(--space-title) pb-4" /> : <Header />}
				<div className="page-grid">
					<Lines className="lg:col-start-3 lg:col-end-10" />
				</div>
			</>
		);
	return (
		<div aria-hidden="true" data-skeleton={shape}>
			{body}
		</div>
	);
}
