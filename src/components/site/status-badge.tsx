// The publishing status after a page's title, for the editors who see a page that is not published
// (src/views/status.ts): Draft, Scheduled or Expired, as a ReUI badge. It renders with the title, from the
// same answer, so it never moves anything. useStatusBadge gives the badge with its label: the title
// (src/components/site/fit-text.tsx) counts the label's length into its size and reads it after a hidden
// separator, so the heading's name is "Sourdough, Draft".
import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import { Badge } from '@/components/reui/badge';
import type { EntryRow } from '@/cms/schemas';
import { publishStatus, type PublishStatus } from '@/views/status';

const variants = { draft: 'warning-light', scheduled: 'info-light', expired: 'destructive-light' } as const satisfies Record<PublishStatus, string>;

/** A badge after a title: what it says (for the title's size) and how it looks. */
export type TitleBadge = { label: string; node: ReactNode };

/** The entry's status badge, or undefined for a published entry. */
export function useStatusBadge(entry: Pick<EntryRow, 'published' | 'date' | 'draft' | 'expires'>): TitleBadge | undefined {
	const t = useTranslations('Status');
	const status = publishStatus(entry);
	if (!status) return undefined;
	const label = t(status);
	return {
		label,
		node: (
			<Badge data-status={status} variant={variants[status]} size="lg" radius="full" className="ms-3 -translate-y-[0.15em] align-middle tracking-normal">
				{label}
			</Badge>
		),
	};
}
