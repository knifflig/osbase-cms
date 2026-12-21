// The contents of a multipage post (the starter's docs/components/site/docs-sidebar.tsx): every page as
// a tree, the current one marked (aria-current, weight and the signal colour). The start page heads it.
import { useTranslations } from 'use-intl';
import { cx } from '@/lib/cx';
import type { TreeNode } from '@/views/queries';
import { CmsLink } from './cms-link';

export function DocsSidebar({ tree, current }: { tree: readonly TreeNode[]; current: string }) {
	const t = useTranslations('Entry');
	const list = (nodes: readonly TreeNode[], nested: boolean) => (
		<ul className={cx('space-y-1', nested && 'ms-3 mt-1 border-s ps-3')}>
			{nodes.map(({ entry, children }) => {
				const here = entry.path === current;
				return (
					<li key={entry.path}>
						<CmsLink
							to={entry.path}
							aria-current={here ? 'page' : undefined}
							className={cx('block rounded-md py-1 text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground', here && 'font-semibold text-signal hover:text-signal')}
						>
							{entry.title}
						</CmsLink>
						{children.length > 0 && list(children, true)}
					</li>
				);
			})}
		</ul>
	);
	const [root] = tree;
	return (
		<nav aria-label={t('contents')} className="text-sm">
			{root && (
				<CmsLink
					to={root.entry.path}
					aria-current={root.entry.path === current ? 'page' : undefined}
					className={cx('mb-4 block font-semibold text-balance hover:text-signal', root.entry.path === current && 'text-signal')}
				>
					{root.entry.title}
				</CmsLink>
			)}
			{root && list(root.children, false)}
		</nav>
	);
}
