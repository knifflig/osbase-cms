// An entry's tags as badges (the starter's docs/components/site/tag-list.tsx). Tags have no pages of
// their own (the CMS has none), so they are not links.
import { Badge } from '@/components/ui/badge';

export function TagList({ tags, label }: { tags: readonly string[]; label: string }) {
	if (!tags.length) return null;
	return (
		<div className="flex flex-wrap items-center gap-2">
			<span className="sr-only">{label}:</span>
			<ul className="flex flex-wrap gap-2">
				{tags.map((tag) => (
					<li key={tag}>
						<Badge variant="secondary">#{tag}</Badge>
					</li>
				))}
			</ul>
		</div>
	);
}
