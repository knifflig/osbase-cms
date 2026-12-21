'use no memo';
// The banner over a page only some readers see: an entry that is not published (an editor reads a draft,
// a scheduled or an expired note: cms_entries.published is false) or a shared draft (?share=, src/auth/share.ts).
import { useTranslations } from 'use-intl';
import type { Resolved } from '@/cms/schemas';

/** Which banner a page gets, if any. */
export function previewOf(page: Resolved | null): 'shared' | 'unpublished' | null {
	if (page?.kind !== 'entry') return null;
	if ((page as { shared?: unknown }).shared === true) return 'shared';
	return page.entry.published ? null : 'unpublished';
}

export default function PreviewBanner({ page }: { page: Resolved | null }) {
	const t = useTranslations('Preview');
	const kind = previewOf(page);
	if (!kind) return null;
	return (
		<p data-preview={kind} className="border-b bg-muted px-4 py-2 text-center text-sm">
			{t(kind)}
		</p>
	);
}
