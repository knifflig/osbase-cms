// The publishing status after a page's title, for the editors who see a page that is not published
// (src/views/status.ts): Draft, Scheduled or Expired, as a ReUI badge. It renders with the title, from the
// same answer, so it never moves anything.
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/reui/badge';
import type { EntryRow } from '@/cms/schemas';
import { publishStatus, type PublishStatus } from '@/views/status';

const variants = { draft: 'warning-light', scheduled: 'info-light', expired: 'destructive-light' } as const satisfies Record<PublishStatus, string>;

export function StatusBadge({ entry }: { entry: Pick<EntryRow, 'published' | 'date' | 'draft' | 'expires'> }) {
	const t = useTranslations('Status');
	const status = publishStatus(entry);
	if (!status) return null;
	return (
		<Badge data-status={status} variant={variants[status]} size="lg" radius="full" className="ms-3 -translate-y-[0.15em] align-middle tracking-normal">
			{t(status)}
		</Badge>
	);
}
