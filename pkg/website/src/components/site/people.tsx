// A post's authors (the starter's components/site/people.tsx): a small round picture (the author
// entry's cover) and the name, linking the author's page; and one author's box at the end of a post.
// An author without a picture shows the name only, with no empty well in its place. A picture fades
// in and the name moves in beside it (opacity and translate, so nothing counts as a layout shift; not
// with prefers-reduced-motion: .person-in in src/styles.css).
import { cx } from '@/lib/cx';
import type { Person } from '@/views/cards';
import { CmsLink } from './cms-link';
import { Cover } from './cover';

export function People({ people, className }: { people: readonly Person[]; className?: string }) {
	return (
		<ul className={cx('flex flex-wrap gap-x-4 gap-y-2', className)}>
			{people.map((p) => (
				<li key={p.path ?? p.title} className="flex items-center gap-2" data-person={p.image ? 'picture' : 'name'}>
					{p.image && <Cover row={p.image} alt="" className="person-in aspect-square size-7 shrink-0 rounded-full" />}
					{p.path ? (
						<CmsLink to={p.path} className="person-in font-medium hover:text-signal">
							{p.title}
						</CmsLink>
					) : (
						<span className="person-in font-medium">{p.title}</span>
					)}
				</li>
			))}
		</ul>
	);
}

export function AuthorBox({ person, label }: { person: Person; label: string }) {
	return (
		<div className="flex gap-4 border-t pt-6" data-person={person.image ? 'picture' : 'name'}>
			{person.image && <Cover row={person.image} alt="" className="person-in aspect-square size-14 shrink-0 rounded-full" />}
			<div className="person-in space-y-1">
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
