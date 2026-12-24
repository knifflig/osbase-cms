// ReUI's navigation menu (@reui/c-navigation-menu-1), ported from the starter's
// components/site/desktop-nav.tsx: items in the trigger style, quiet until hovered; the item of the section
// the page is in (data-here) underlined in the signal colour, at the bar's bottom edge. An item with children opens a
// panel with the item itself (a trigger is a button, so its page is the panel's first link) and its
// children (Base UI's navigation menu: Enter/Space opens, arrows move, Escape closes). Links are plain
// <a>: the router intercepts them (src/router/router.ts). The sign-in button at the Sign in item is a
// NavigationMenuLink rendered as that button, so the arrow keys reach it like the links beside it.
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
import { currentSection, itemKey, type MenuItem, type SignInProps, type SignInSlot } from '@/cms/menu';
import { cn } from '@/lib/utils';

const item = cn(
	navigationMenuTriggerStyle(),
	'font-ui font-normal whitespace-nowrap text-muted-foreground hover:text-foreground data-popup-open:text-foreground data-here:text-foreground data-here:underline data-here:decoration-signal data-here:decoration-2 data-here:underline-offset-[1.15em]',
);

type Current = 'page' | 'true' | undefined;

export function DesktopNav({ items, path, label, external, signIn }: { items: MenuItem[]; path: string; label: string; external: string; signIn?: SignInSlot }) {
	const here = (i: MenuItem): Current => (i.path === path ? 'page' : undefined);
	const section = currentSection(items, path);
	const current = (n: number, i: MenuItem): Current => (n === section ? (here(i) ?? 'true') : undefined);
	const marked = (n: number) => (n === section ? '' : undefined);
	const target = (i: MenuItem, mark: Current = here(i)) =>
		i.external ? <a href={i.href} {...newTab} /> : <a href={i.href} hrefLang={i.hrefLang} aria-current={mark} />;
	return (
		<NavigationMenu aria-label={label} align="start">
			<NavigationMenuList className="gap-1">
				{items.map((i, n) =>
					i.kind === 'sign-in' ? (
						<NavigationMenuItem key={itemKey(i)} data-sign-in="">
							{/* a member of the menu's focus group (arrow keys), drawn as the sign-in button */}
							<NavigationMenuLink className={item} render={(props) => <>{signIn?.(String(props.className ?? item), props as SignInProps)}</>} />
						</NavigationMenuItem>
					) : i.children.length ? (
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
