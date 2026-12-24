// A CMS file embedded in a body (![[file]]), ported from the starter's components/cms/cms-media.tsx:
// an image with its intrinsic size; anything else (or a file the page has no row for) its alt text. An
// image in a note's HTML (`<img src="hero-card.svg" style=…>`, src/markdown/html.ts) keeps its own style,
// class and size, and is found by its file name when the page has no row for it.
import { Suspense, type CSSProperties } from 'react';
import { useTranslations } from 'use-intl';
import type { MediaRow } from '@/cms/schemas';
import { mediaNamed, useQuery } from '@/views/data';
import { MediaImage } from './media-image';

export type HtmlImage = { className?: string; style?: CSSProperties; width?: number; height?: number };

/** `inline`: inside a paragraph's text, so without the <figure> of its caption. `html`: an <img> of a note's HTML. */
export function CmsMedia({ row, alt, inline = false, html }: { row: MediaRow | undefined; alt?: string; inline?: boolean; html?: HtmlImage }) {
	const t = useTranslations('Entry');
	const text = alt ?? row?.alt ?? '';
	if (!row || row.kind !== 'image') return text ? <span className="block text-sm text-muted-foreground italic">{t('imageUnavailable', { alt: text })}</span> : null;
	if (html) return <MediaImage row={row} alt={text} caption={false} className={html.className ?? 'h-auto max-w-full'} style={html.style} width={html.width} height={html.height} />;
	return <MediaImage row={row} alt={(alt || row.alt) ?? ''} caption={!inline} className={inline ? 'inline h-auto max-w-full rounded-lg' : undefined} />;
}

/** An <img> of a note's HTML naming a vault file the page has no row for: looked up by its name. */
export function NamedMedia({ name, alt, html }: { name: string; alt?: string; html: HtmlImage }) {
	return (
		<Suspense fallback={<span data-media-pending="" className={html.className} style={{ display: 'inline-block', ...html.style }} />}>
			<Named name={name} alt={alt} html={html} />
		</Suspense>
	);
}

function Named({ name, alt, html }: { name: string; alt?: string; html: HtmlImage }) {
	const row = useQuery(() => mediaNamed(name));
	return <CmsMedia row={row} alt={alt} html={html} />;
}
