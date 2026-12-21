// The content column every page shares, on the page grid (the starter's
// docs/components/site/content-column.tsx): full width on small screens, columns 3–12 from lg up.
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

export function ContentColumn({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<div className="page-grid">
			<div className={cx('min-w-0 lg:col-start-3 lg:col-end-13', className)}>{children}</div>
		</div>
	);
}
