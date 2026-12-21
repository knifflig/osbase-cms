// The main menu as a tree, for the mobile sheet (ported from the starter's components/site/menu-tree.tsx):
// every level, the current page marked (aria-current, weight and the signal colour).
import { MenuLabel, newTab } from '@/components/site/menu-label';
import type { MenuItem } from '@/cms/menu';
import { cx } from '@/lib/cx';

export function MenuTree({ items, path, label, external }: { items: MenuItem[]; path: string; label: string; external: string }) {
	const list = (nodes: MenuItem[], nested = false) => (
		<ul className={cx('flex flex-col', nested ? 'ms-3 border-s ps-3' : 'gap-1')}>
			{nodes.map((n) => {
				const className = cx('block py-2 aria-[current=page]:text-signal', nested ? 'text-muted-foreground aria-[current=page]:font-medium' : 'text-lg font-medium');
				return (
					<li key={n.href + n.label}>
						{n.external ? (
							<a href={n.href} {...newTab} className={className}>
								<MenuLabel item={n} external={external} />
							</a>
						) : (
							<a href={n.href} hrefLang={n.hrefLang} aria-current={n.path === path ? 'page' : undefined} className={className}>
								{n.label}
							</a>
						)}
						{n.children.length > 0 && list(n.children, true)}
					</li>
				);
			})}
		</ul>
	);
	return <nav aria-label={label}>{list(items)}</nav>;
}
