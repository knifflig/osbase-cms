// ReUI's navigation menu (@reui/c-navigation-menu-1), ported from the starter's
// components/site/desktop-nav.tsx: items in the trigger style, in ink at body size; the item of the section
// the page is in (data-here) gets a 2px signal bar on the bar's bottom edge. An item with children opens a
// panel with the item itself (a trigger is a button, so its page is the panel's first link) and its
// children (Base UI's navigation menu: Enter/Space opens, arrows move, Escape closes). Links are plain
// <a>: the router intercepts them (src/router/router.ts).
import { MenuLabel, newTab } from '@/components/site/menu-label';
import {
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
	NavigationMenuTrigger,
	navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu';
import { currentSection, type MenuItem } from '@/cms/menu';
import { cn } from '@/lib/utils';

const item = cn(
	navigationMenuTriggerStyle(),
	'relative text-base font-normal whitespace-nowrap text-foreground hover:bg-transparent hover:text-signal focus:bg-transparent data-popup-open:bg-transparent data-popup-open:text-signal data-here:after:absolute data-here:after:inset-x-2.5 data-here:after:bottom-[calc((2.25rem-var(--header-height))/2)] data-here:after:h-0.5 data-here:after:bg-signal',
);

type Current = 'page' | 'true' | undefined;

export function DesktopNav({ items, path, label, external }: { items: MenuItem[]; path: string; label: string; external: string }) {
	const here = (i: MenuItem): Current => (i.path === path ? 'page' : undefined);
	const section = currentSection(items, path);
	const current = (n: number, i: MenuItem): Current => (n === section ? (here(i) ?? 'true') : undefined);
	const marked = (n: number) => (n === section ? '' : undefined);
	const target = (i: MenuItem, mark: Current = here(i)) =>
		i.external ? <a href={i.href} {...newTab} /> : <a href={i.href} hrefLang={i.hrefLang} aria-current={mark} />;
	return (
		<NavigationMenu aria-label={label} align="end">
			<NavigationMenuList className="gap-1">
				{items.map((i, n) =>
					i.children.length ? (
						<NavigationMenuItem key={i.href + i.label}>
							<NavigationMenuTrigger className={item} data-here={marked(n)} aria-current={current(n, i)}>
								{i.label}
							</NavigationMenuTrigger>
							<NavigationMenuContent className="w-80 p-2">
								<ul className="grid gap-0.5">
									{[{ ...i, children: [] }, ...i.children].map((c, m) => (
										<li key={c.href + c.label}>
											<NavigationMenuLink render={target(c)} className={cn('block rounded-md px-3 py-2', m === 0 && 'font-medium')}>
												<MenuLabel item={c} external={external} />
											</NavigationMenuLink>
											{c.children.length > 0 && (
												<ul className="ms-3 border-s ps-2">
													{c.children.map((g) => (
														<li key={g.href + g.label}>
															<NavigationMenuLink render={target(g)} className="block rounded-md px-3 py-1.5 text-muted-foreground">
																<MenuLabel item={g} external={external} />
															</NavigationMenuLink>
														</li>
													))}
												</ul>
											)}
										</li>
									))}
								</ul>
							</NavigationMenuContent>
						</NavigationMenuItem>
					) : (
						<NavigationMenuItem key={i.href + i.label}>
							<NavigationMenuLink render={target(i, current(n, i))} className={item} data-here={marked(n)}>
								<MenuLabel item={i} external={external} />
							</NavigationMenuLink>
						</NavigationMenuItem>
					),
				)}
			</NavigationMenuList>
		</NavigationMenu>
	);
}
