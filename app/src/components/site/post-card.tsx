// One post (or page, or collection entry) as a card (the starter's components/site/post-card.tsx):
// its cover (only when it has one: no empty frame), a meta line (category, date), the title as the card's one link (its ::after covers the card,
// so the whole card is clickable while screen readers hear one link), the description.
import { useLocale } from 'use-intl';
import { formatDate } from '@/views/dates';
import type { Card } from '@/views/cards';
import { CmsLink } from './cms-link';
import { Cover } from './cover';

export function PostCard({ card, headingLevel = 2, lead = false }: { card: Card; headingLevel?: 2 | 3; lead?: boolean }) {
	const locale = useLocale();
	const Heading = `h${headingLevel}` as const;
	const meta = [card.postTitle ?? card.category?.title, card.date && formatDate(card.date, locale)].filter(Boolean);
	return (
		<article className="group relative flex flex-col gap-4">
			{card.image?.kind === 'image' && <Cover row={card.image} alt={card.imageAlt} lead={lead} />}
			<div className="flex flex-col gap-2">
				{meta.length > 0 && (
					<p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
						{meta.map((m, i) => (
							<span key={i}>{m}</span>
						))}
					</p>
				)}
				<Heading className="text-lg leading-snug font-semibold tracking-tight text-balance">
					<CmsLink to={card.path} className="transition-colors duration-(--duration-fast) group-hover:text-signal after:absolute after:inset-0">
						{card.title}
					</CmsLink>
				</Heading>
				{card.description && <p className="line-clamp-3 text-muted-foreground">{card.description}</p>}
			</div>
		</article>
	);
}
