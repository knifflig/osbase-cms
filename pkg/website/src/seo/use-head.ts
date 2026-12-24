// The head manager's hook: title, description, canonical, hreflang, Open Graph, JSON-LD, robots and feed
// (src/seo/head.ts, written by src/seo/apply.ts) from their own chunk, right after the page rendered, so
// the first page's JavaScript stays small. Search engines that render JavaScript see it all;
// crawlers that do not get the site-level tags the export writes into index.html.
import { useEffect } from 'react';
import { cms } from '@/cms/client';
import type { Shell } from '@/cms/contract';
import type { Resolved } from '@/cms/schemas';
import { useRouter } from '@/router/context';

export type HeadInput = { shell: Shell; lang: string; path: string; page: Resolved | null };

export function useHead({ shell, lang, path, page }: HeadInput): void {
	const router = useRouter();
	// while the next address loads, the last page stays on screen: its head stays until the page resolved
	// for this address (the page cache's own entry) is there
	const stale = !page || cms().pages.peek(path) !== page;
	useEffect(() => {
		if (stale) return;
		let current = true;
		import('./apply').then(
			({ applyHead, buildHead }) => {
				// only the latest page writes: a slow chunk never overwrites a newer page's head
				if (current) applyHead(buildHead({ shell, lang, path, page, config: cms().config, href: router.href, baseURI: document.baseURI }));
			},
			() => undefined,
		);
		return () => {
			current = false;
		};
	}, [shell, lang, path, page, router, stale]);
}
