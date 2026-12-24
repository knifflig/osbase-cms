// The publishing status of an entry only editors see (cms_entries.published is false): a draft, an expired
// note (its `expires` has passed) or a scheduled one (it has a date, so the CMS holds it back until then).
// The CMS says only that it is not published (cms.entry_is_published); which of the three is worked out
// here from the same columns, in this order: `draft`, then a past `expires`, then a `date`; anything else
// is a draft. A date in the past with published false still reads as Scheduled: the CMS has not caught up
// with it yet (its next rebuild publishes it), which is closer than Draft.
import type { EntryRow } from '@/cms/schemas';

export type PublishStatus = 'draft' | 'scheduled' | 'expired';

export function publishStatus(entry: Pick<EntryRow, 'published' | 'date' | 'draft' | 'expires'>, now = Date.now()): PublishStatus | null {
	if (entry.published) return null;
	if (entry.draft) return 'draft';
	const at = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Number.NaN);
	if (at(entry.expires) <= now) return 'expired';
	if (entry.date) return 'scheduled';
	return 'draft';
}
