// A post's authors (the starter's docs/components/site/people.tsx): a small round picture (the author
// entry's cover, else an empty round well of the same size, so the names never move when the pictures
// arrive) and the name, linking the author's page; and one author's box at the end of a post.
import { cx } from '@/lib/cx';
import type { Person } from '@/views/cards';
import { CmsLink } from './cms-link';
import { Cover } from './cover';

export function People({ people, className }: { people: readonly Person[]; className?: string }) {
	return (
		<ul className={cx('flex flex-wrap gap-x-4 gap-y-2', className)}>
			{people.map((p) => (
				<li key={p.path ?? p.title} className="flex items-center gap-2">
					<Cover row={p.image} alt="" className="aspect-square size-7 shrink-0 rounded-full" />
					{p.path ? (
						<CmsLink to={p.path} className="font-medium hover:text-signal">
							{p.title}
						</CmsLink>
					) : (
						<span className="font-medium">{p.title}</span>
					)}
				</li>
			))}
		</ul>
	);
}

export function AuthorBox({ person, label }: { person: Person; label: string }) {
	return (
		<div className="flex gap-4 border-t pt-6">
			<Cover row={person.image} alt="" className="aspect-square size-14 shrink-0 rounded-full" />
			<div className="space-y-1">
				<p className="text-sm text-muted-foreground">{label}</p>
				<p className="font-semibold">
					{person.path ? (
						<CmsLink to={person.path} className="hover:text-signal">
							{person.title}
						</CmsLink>
					) : (
						person.title
					)}
				</p>
				{person.description && <p className="text-muted-foreground">{person.description}</p>}
			</div>
		</div>
	);
}
