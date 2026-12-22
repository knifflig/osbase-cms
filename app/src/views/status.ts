// The publishing status of an entry only editors see (cms_entries.published is false): a draft, a note
// scheduled for later (its date is still to come) or an expired one (its `expires` has passed). The CMS
// says only that it is not published (cms.entry_is_published); which of the three is worked out here from
// the same columns.
import type { EntryRow } from '@/cms/schemas';

export type PublishStatus = 'draft' | 'scheduled' | 'expired';

export function publishStatus(entry: Pick<EntryRow, 'published' | 'date' | 'draft' | 'expires'>, now = Date.now()): PublishStatus | null {
	if (entry.published) return null;
	if (entry.draft) return 'draft';
	const at = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Number.NaN);
	if (at(entry.date) > now) return 'scheduled';
	if (at(entry.expires) <= now) return 'expired';
	return 'draft';
}
