'use no memo';
// The banner over a shared draft (?share=, src/auth/share.ts). An editor's draft, scheduled or expired
// note has a badge after its title instead (src/components/site/status-badge.tsx).
import { useTranslations } from 'use-intl';
import type { Resolved } from '@/cms/schemas';

/** Which banner a page gets, if any. */
export function previewOf(page: Resolved | null): 'shared' | null {
	return page?.kind === 'entry' && (page as { shared?: unknown }).shared === true ? 'shared' : null;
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
