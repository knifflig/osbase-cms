'use no memo';
// The header's navigation on small screens (ported from the starter's components/mobile-nav.tsx): a menu
// button that opens a sheet from the inline end with the whole menu (src/components/site/menu-tree.tsx). The sheet (Base UI's dialog) is its own chunk, loaded on
// the first open, so it costs the first page nothing. Following a link inside closes it.
import MenuIcon from 'lucide-react/icons/menu';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button-variants';
import type { MenuItem, SignInSlot } from '@/cms/menu';

const MobileSheet = lazy(() => import('./mobile-sheet'));

type Labels = { open: string; close: string; title: string; nav: string; external: string };

export function MobileNav({ labels, dir, menu, children }: { labels: Labels; dir: 'ltr' | 'rtl'; menu: { items: MenuItem[]; path: string; signIn?: SignInSlot }; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const [wanted, setWanted] = useState(false);
	return (
		<>
			<button
				type="button"
				className={buttonVariants({ variant: 'ghost', size: 'icon' })}
				aria-expanded={open}
				aria-haspopup="dialog"
				// where focus returns after the account dialog opened from the sheet (src/auth/account-button.tsx)
				data-menu-trigger=""
				onClick={() => {
					setWanted(true);
					setOpen(true);
				}}
			>
				<MenuIcon aria-hidden="true" />
				<span className="sr-only">{labels.open}</span>
			</button>
			{wanted && (
				<Suspense>
					<MobileSheet open={open} onOpenChange={setOpen} side={dir === 'rtl' ? 'left' : 'right'} labels={labels} menu={menu}>
						{children}
					</MobileSheet>
				</Suspense>
			)}
		</>
	);
}
