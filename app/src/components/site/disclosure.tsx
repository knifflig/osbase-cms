// A native disclosure (<details>) between two hairlines, with a chevron that turns when open (the
// starter's docs/components/site/disclosure.tsx): the folded side column on narrow screens.
import ChevronDownIcon from 'lucide-react/icons/chevron-down';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

export function Disclosure({ summary, children, className }: { summary: ReactNode; children: ReactNode; className?: string }) {
	return (
		<details className={cx('group/disclosure border-y text-sm', className)}>
			<summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
				{summary}
				<ChevronDownIcon aria-hidden="true" className="size-4 text-muted-foreground transition-transform duration-(--duration-fast) group-open/disclosure:rotate-180" />
			</summary>
			<div className="pb-4">{children}</div>
		</details>
	);
}
