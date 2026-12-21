// A CMS file embedded in a body (![[file]]), ported from the starter's docs/components/cms/cms-media.tsx:
// an image with its intrinsic size; anything else (or a file the page has no row for) its alt text.
import { useTranslations } from 'use-intl';
import type { MediaRow } from '@/cms/schemas';
import { MediaImage } from './media-image';

/** `inline`: inside a paragraph's text, so without the <figure> of its caption. */
export function CmsMedia({ row, alt, inline = false }: { row: MediaRow | undefined; alt?: string; inline?: boolean }) {
	const t = useTranslations('Entry');
	const text = alt || row?.alt || '';
	if (!row || row.kind !== 'image') return text ? <span className="block text-sm text-muted-foreground italic">{t('imageUnavailable', { alt: text })}</span> : null;
	return <MediaImage row={row} alt={text} caption={!inline} className={inline ? 'inline h-auto max-w-full rounded-lg' : undefined} />;
}
