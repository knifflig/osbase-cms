'use no memo';
// A menu item's label (ported from the starter's components/site/menu-label.tsx); an item that leads to
// another site opens in a new tab (`newTab`), gets a small arrow, and screen readers hear `external`.
import ArrowUpRightIcon from 'lucide-react/icons/arrow-up-right';
import type { MenuItem } from '@/cms/menu';

/** The attributes of a link to another site: a new tab, which learns neither this page nor its address. */
export const newTab = { target: '_blank', rel: 'noopener noreferrer' } as const;

export function MenuLabel({ item, external }: { item: MenuItem; external: string }) {
	if (!item.external) return item.label;
	return (
		<span>
			{item.label}
			<ArrowUpRightIcon aria-hidden="true" className="ms-1 inline size-[0.9em] shrink-0 align-[-0.1em] rtl:-scale-x-100" />
			<span className="sr-only"> {external}</span>
		</span>
	);
}
