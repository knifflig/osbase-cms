// The title block of a page on the page grid, in the content column every page shares (from lg up,
// columns 3–12); ported from the starter's docs/components/site/page-header.tsx.
import type { ReactNode } from 'react';
import { FitDescription, FitTitle } from './fit-text';

export function PageHeader({ title, description, size = 'page', children }: { title: string | null; description?: string | null; size?: 'display' | 'page'; children?: ReactNode }) {
	return (
		<header className="page-grid gap-y-2 pt-(--space-title) pb-4">
			{children && <div className="lg:col-start-3 lg:col-end-13">{children}</div>}
			<FitTitle text={title ?? ''} size={size} className="lg:col-start-3 lg:col-end-12" />
			<FitDescription text={description} className="lg:col-start-3 lg:col-end-10" />
		</header>
	);
}
