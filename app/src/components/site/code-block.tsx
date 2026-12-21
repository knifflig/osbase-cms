// A code block with a button that copies its text (ported from the starter's
// docs/components/site/code-block.tsx). It renders plain first; when its language is one Shiki knows,
// src/markdown/highlight.ts (its own chunk, loaded only now) highlights it after the page has painted,
// as React elements (no HTML string).
import CheckIcon from 'lucide-react/icons/check';
import CopyIcon from 'lucide-react/icons/copy';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';

export function CodeBlock({ code, lang, children, labels }: { code: string; lang: string | null; children: ReactNode; labels: { copy: string; copied: string } }) {
	const ref = useRef<HTMLDivElement>(null);
	const [copied, setCopied] = useState(false);
	const [highlighted, setHighlighted] = useState<{ code: string; lang: string | null; element: ReactNode } | null>(null);
	useEffect(() => {
		if (!lang) return;
		let live = true;
		import('@/markdown/highlight')
			.then(({ highlight }) => highlight(code, lang))
			.then((tree) => {
				if (live && tree) setHighlighted({ code, lang, element: toJsxRuntime(tree, { Fragment, jsx, jsxs }) });
			})
			// highlighting is an extra: when it cannot load, the plain block stays
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [code, lang]);
	const shown = highlighted?.code === code && highlighted.lang === lang ? highlighted.element : children;
	return (
		<div ref={ref} className="group/code relative" data-highlighted={shown === children ? undefined : ''}>
			{shown}
			<button
				type="button"
				onClick={() => {
					navigator.clipboard.writeText(ref.current?.querySelector('pre')?.innerText ?? code).then(
						() => {
							setCopied(true);
							window.setTimeout(() => setCopied(false), 2000);
						},
						// clipboard blocked: nothing to do
						() => undefined,
					);
				}}
				className="absolute end-2 top-2 inline-flex size-8 items-center justify-center rounded-md border bg-background text-muted-foreground transition-opacity duration-(--duration-fast) group-hover/code:opacity-100 hover:text-foreground focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
			>
				{copied ? <CheckIcon aria-hidden="true" className="size-4" /> : <CopyIcon aria-hidden="true" className="size-4" />}
				<span className="sr-only" aria-live="polite">
					{copied ? labels.copied : labels.copy}
				</span>
			</button>
		</div>
	);
}
