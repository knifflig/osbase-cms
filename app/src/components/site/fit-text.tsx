// A page's title and its description, each in a box of its own that does not depend on the text, so the
// body below starts at the same height on every page of a kind (the fit-rows utility in src/styles.css);
// ported from the starter's components/site/fit-text.tsx. The title's box holds two rows of its
// smallest size (a longer title takes more room, it is never cut); the description's holds three rows of
// small text, past them it is cut with an ellipsis.
import type { CSSProperties, ReactNode } from 'react';
import { cx } from '@/lib/cx';

const chars = (text: string) => ({ '--chars': Math.max([...text].length, 1) }) as CSSProperties;

const titles = {
	// homes: display size, down to the size of a page title
	display: '[--fit-box:calc(2*var(--fit-leading)*var(--text-2xl))] [--fit-leading:1.05] [--fit-min:var(--text-2xl)] [--fit-size:var(--text-display)] tracking-[-0.035em]',
	// posts, pages, overviews
	page: '[--fit-box:calc(2*var(--fit-leading)*var(--text-lg))] [--fit-leading:1.15] [--fit-min:var(--text-lg)] [--fit-size:var(--text-2xl)] tracking-tight',
};

/** `after`: shown at the end of the title's last line (a page's publishing status). */
export function FitTitle({ text, size = 'page', className, after }: { text: string; size?: keyof typeof titles; className?: string; after?: ReactNode }) {
	return (
		<div className={cx('@container', className)}>
			<h1 className={cx('fit-rows font-semibold text-balance', titles[size])} style={chars(text)}>
				{text}
				{after}
			</h1>
		</div>
	);
}

export function FitDescription({ text, className }: { text?: string | null; className?: string }) {
	return (
		<div data-slot="description" className={cx('@container max-w-(--measure) text-lg [--fit-box:calc(3*var(--fit-leading)*var(--text-sm))] [--fit-leading:1.35]', className)}>
			{text ? (
				<p className="line-clamp-3 h-(--fit-box) fit-rows text-muted-foreground [--fit-min:var(--text-sm)] [--fit-size:var(--text-lg)]" style={chars(text)}>
					{text}
				</p>
			) : (
				<div aria-hidden="true" className="h-(--fit-box)" />
			)}
		</div>
	);
}
