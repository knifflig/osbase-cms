// The previous and next page in reading order (a book's pages, a series' posts), below a hairline (the
// starter's docs/components/site/prev-next.tsx). `titles` gives each address's title.
import ArrowLeftIcon from 'lucide-react/icons/arrow-left';
import ArrowRightIcon from 'lucide-react/icons/arrow-right';
import { useTranslations } from 'use-intl';
import { CmsLink } from './cms-link';

export function PrevNext({ prev, next, titles }: { prev: string | null; next: string | null; titles: ReadonlyMap<string, string> }) {
	const t = useTranslations('Entry');
	if (!prev && !next) return null;
	const title = (path: string) => titles.get(path) ?? path;
	const link = 'group flex flex-col gap-1';
	const label = 'inline-flex items-center gap-1.5 text-sm text-muted-foreground';
	const arrow = 'size-4 rtl:-scale-x-100';
	return (
		<nav aria-label={t('pager')} className="grid gap-6 border-t pt-6 sm:grid-cols-2">
			{prev ? (
				<CmsLink to={prev} rel="prev" className={link}>
					<span className={label}>
						<ArrowLeftIcon aria-hidden="true" className={arrow} />
						{t('previous')}
					</span>
					<span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">{title(prev)}</span>
				</CmsLink>
			) : (
				<span className="hidden sm:block" />
			)}
			{next && (
				<CmsLink to={next} rel="next" className={`${link} sm:items-end sm:text-end`}>
					<span className={label}>
						{t('next')}
						<ArrowRightIcon aria-hidden="true" className={arrow} />
					</span>
					<span className="font-medium transition-colors duration-(--duration-fast) group-hover:text-signal">{title(next)}</span>
				</CmsLink>
			)}
		</nav>
	);
}
