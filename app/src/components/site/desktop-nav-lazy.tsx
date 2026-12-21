'use no memo';
// The header menu for the first paint: the same top-level items as plain links, in the same classes as
// the full menu (src/components/site/desktop-nav.tsx), which loads when the browser is idle or the
// reader reaches for the menu and then takes over. Base UI's navigation menu and Floating UI (about 30 KB
// gzipped) so stay out of the first page's JavaScript; the static items look and link the same, only an
// item's panel waits for the full menu.
import ChevronDownIcon from 'lucide-react/icons/chevron-down';
import { lazy, Suspense, useEffect, useState } from 'react';
import { MenuLabel, newTab } from '@/components/site/menu-label';
import { currentSection, type MenuItem } from '@/cms/menu';

const DesktopNav = lazy(() => import('./desktop-nav').then((m) => ({ default: m.DesktopNav })));

type Props = { items: MenuItem[]; path: string; label: string; external: string };

// navigationMenuTriggerStyle() of src/components/ui/navigation-menu.tsx plus desktop-nav.tsx's own item
// classes: keep the three in step
export const ITEM =
	'group/navigation-menu-trigger inline-flex h-9 w-max items-center justify-center rounded-lg px-2.5 py-1.5 transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-1 relative text-base font-normal whitespace-nowrap text-foreground hover:bg-transparent hover:text-signal focus:bg-transparent data-here:after:absolute data-here:after:inset-x-2.5 data-here:after:bottom-[calc((2.25rem-var(--header-height))/2)] data-here:after:h-0.5 data-here:after:bg-signal';

function StaticNav({ items, path, label, external, onIntent }: Props & { onIntent: () => void }) {
	const section = currentSection(items, path);
	return (
		<nav aria-label={label} className="relative flex max-w-max flex-1 items-center justify-center" onPointerEnter={onIntent} onFocus={onIntent}>
			<ul className="group flex flex-1 list-none items-center justify-center gap-1">
				{items.map((i, n) => (
					<li key={i.href + i.label} className="relative">
						<a
							href={i.href}
							{...(i.external ? newTab : { hrefLang: i.hrefLang })}
							className={ITEM}
							data-here={n === section ? '' : undefined}
							aria-current={n === section ? (i.path === path ? 'page' : 'true') : undefined}
						>
							<MenuLabel item={i} external={external} />
							{i.children.length > 0 && <ChevronDownIcon aria-hidden="true" className="relative top-px ms-1 size-3" />}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}

export function DesktopNavLazy(props: Props) {
	const [load, setLoad] = useState(false);
	useEffect(() => {
		if (load) return;
		const win = window;
		if (typeof win.requestIdleCallback === 'function') {
			const id = win.requestIdleCallback(() => setLoad(true), { timeout: 3000 });
			return () => win.cancelIdleCallback(id);
		}
		const id = win.setTimeout(() => setLoad(true), 1000);
		return () => win.clearTimeout(id);
	}, [load]);
	const fallback = <StaticNav {...props} onIntent={() => setLoad(true)} />;
	return load ? (
		<Suspense fallback={fallback}>
			<DesktopNav {...props} />
		</Suspense>
	) : (
		fallback
	);
}
