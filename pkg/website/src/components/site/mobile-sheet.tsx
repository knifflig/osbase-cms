// The mobile menu's sheet (src/components/site/mobile-nav.tsx loads it on the first open).
import type { ReactNode } from 'react';
import { MenuTree } from '@/components/site/menu-tree';
import type { MenuItem, SignInSlot } from '@/cms/menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	side: 'left' | 'right';
	labels: { close: string; title: string; nav: string; external: string };
	menu: { items: MenuItem[]; path: string; signIn?: SignInSlot };
	children: ReactNode;
};

export default function MobileSheet({ open, onOpenChange, side, labels, menu, children }: Props) {
	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent side={side} closeLabel={labels.close}>
				<SheetHeader>
					<SheetTitle>{labels.title}</SheetTitle>
				</SheetHeader>
				<div
					className="flex flex-col gap-6 px-4"
					onClick={(e) => {
						if ((e.target as HTMLElement).closest('a, [data-close-sheet] button')) onOpenChange(false);
					}}
				>
					<MenuTree items={menu.items} path={menu.path} label={labels.nav} external={labels.external} signIn={menu.signIn} />
					{children}
				</div>
			</SheetContent>
		</Sheet>
	);
}
