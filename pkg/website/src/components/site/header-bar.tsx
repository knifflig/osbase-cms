'use no memo';
// The header's row (ported from the starter's components/site/header-bar.tsx). It watches whether the main
// menu fits its slot ([data-nav-slot]): when the items are wider than the room beside the title and the
// controls, it sets data-collapsed, which hides the items and shows the menu button instead.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export function HeaderBar({ className, children }: { className?: string; children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const [collapsed, setCollapsed] = useState(false);
	useLayoutEffect(() => {
		const slot = ref.current?.querySelector<HTMLElement>('[data-nav-slot]');
		if (!slot) return;
		const check = () => setCollapsed(slot.scrollWidth > slot.clientWidth + 1);
		const resized = new ResizeObserver(check);
		const watch = () => [slot, ...slot.children].forEach((el) => resized.observe(el));
		const changed = new MutationObserver(() => {
			watch();
			check();
		});
		changed.observe(slot, { childList: true, subtree: true });
		watch();
		let live = true;
		void document.fonts?.ready.then(() => live && check());
		return () => {
			live = false;
			resized.disconnect();
			changed.disconnect();
		};
	}, []);
	return (
		<div ref={ref} data-collapsed={collapsed ? '' : undefined} className={className}>
			{children}
		</div>
	);
}
