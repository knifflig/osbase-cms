// A list that shows `step` items and a button for the next `step` (the starter's
// components/site/show-more.tsx): the listing's pagination. The button moves focus to the first item
// it reveals. Unlike the starter's static pages, the app renders only the visible items.
import { Children, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

export function ShowMore({ children, step, label, className }: { children: ReactNode; step: number; label: string; className?: string }) {
	const items = Children.toArray(children);
	const [visible, setVisible] = useState(step);
	return (
		<>
			<ul className={className}>
				{items.slice(0, visible).map((item, i) => (
					<li key={i} tabIndex={i === visible - step && i > 0 ? -1 : undefined}>
						{item}
					</li>
				))}
			</ul>
			{visible < items.length && (
				<div className="mt-10 flex justify-center">
					<Button
						variant="outline"
						size="lg"
						onClick={(e) => {
							const next = visible;
							setVisible(visible + step);
							const list = e.currentTarget.closest('div')?.previousElementSibling;
							window.requestAnimationFrame(() => (list?.children[next] as HTMLElement | undefined)?.focus());
						}}
					>
						{label}
					</Button>
				</div>
			)}
		</>
	);
}
