// The categories of a content base as tabs (the starter's components/site/category-tabs.tsx): each
// one is a page of its own (the category's entry, which lists its posts), "All" is the overview. The
// current one is marked. Hidden when no post has a category.
import { useTranslations } from 'use-intl';
import { cx } from '@/lib/cx';
import { CmsLink } from './cms-link';

export function CategoryTabs({ categories, overview, current }: { categories: readonly { path: string; title: string }[]; overview: string; current: string }) {
	const t = useTranslations('Listing');
	if (!categories.length) return null;
	const tabs = [{ path: overview, title: t('all') }, ...categories];
	return (
		<nav aria-label={t('categories')} className="-mx-(--gutter) overflow-x-auto px-(--gutter)">
			<ul className="flex gap-6 border-b text-sm whitespace-nowrap">
				{tabs.map((tab) => {
					const here = tab.path === current;
					return (
						<li key={tab.path}>
							<CmsLink
								to={tab.path}
								aria-current={here ? 'page' : undefined}
								className={cx(
									'-mb-px block border-b-2 py-3 transition-colors duration-(--duration-fast) hover:text-foreground',
									// either side whole: cx does not merge, so a later class would not win over an earlier one
									here ? 'border-signal font-medium text-foreground' : 'border-transparent text-muted-foreground',
								)}
							>
								{tab.title}
							</CmsLink>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
