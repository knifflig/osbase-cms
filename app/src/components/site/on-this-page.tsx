// The page's own contents (its h2 and h3) as links (the starter's components/site/on-this-page.tsx).
// While the reader scrolls, the section in view is marked (aria-current and the signal colour). The links
// are plain #id anchors (as are the body's footnote and [[#Heading]] links): in history mode the browser
// scrolls to them; in hash mode the router takes a fragment without `#/` as an anchor of the current
// page and keeps the route in front of it (src/router/router.ts, from the app core's review fixes on).
import { useEffect, useState } from 'react';
import { cx } from '@/lib/cx';
import type { Heading } from '@/markdown/headings';

export function OnThisPage({ headings, label, titled = true }: { headings: readonly Heading[]; label: string; titled?: boolean }) {
	const [current, setCurrent] = useState<string | null>(null);
	useEffect(() => {
		const targets = headings.map((h) => document.getElementById(h.id)).filter((el): el is HTMLElement => !!el);
		if (!targets.length) return;
		const observer = new IntersectionObserver(
			() => {
				// the last heading above the top fifth of the viewport
				const line = window.innerHeight * 0.2;
				const above = targets.filter((el) => el.getBoundingClientRect().top <= line);
				setCurrent((above.at(-1) ?? targets[0])?.id ?? null);
			},
			{ rootMargin: '0px 0px -80% 0px', threshold: [0, 1] },
		);
		targets.forEach((el) => observer.observe(el));
		return () => observer.disconnect();
	}, [headings]);
	return (
		<nav aria-label={label} className="text-sm">
			{titled && <p className="mb-3 font-medium">{label}</p>}
			<ol className="space-y-2 border-s">
				{headings.map((h) => (
					<li key={h.id}>
						<a
							href={`#${h.id}`}
							aria-current={current === h.id ? 'true' : undefined}
							className={cx(
								'-ms-px block border-s transition-colors duration-(--duration-fast) hover:text-foreground',
								h.depth === 3 ? 'ps-6' : 'ps-3',
								// either side whole: cx does not merge, so a later class would not win over an earlier one
								current === h.id ? 'border-signal text-foreground' : 'border-transparent text-muted-foreground',
							)}
						>
							{h.text}
						</a>
					</li>
				))}
			</ol>
		</nav>
	);
}
