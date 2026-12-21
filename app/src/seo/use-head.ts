// The head manager's extension point. This stub sets only the document's title; the SEO package replaces
// this file (description, canonical, hreflang, Open Graph, JSON-LD, robots), keeping the signature.
import { useEffect } from 'react';
import type { Shell } from '@/cms/contract';
import type { Resolved } from '@/cms/schemas';
import { siteFor } from '@/cms/site';

export type HeadInput = { shell: Shell; lang: string; path: string; page: Resolved | null };

export function useHead({ shell, lang, page }: HeadInput): void {
	const site = siteFor(shell, lang)?.title ?? '';
	const own = page?.kind === 'entry' ? (page.entry.meta_title ?? page.entry.title) : page?.kind === 'listing' ? page.title : null;
	const title = own && own !== site ? `${own} – ${site}` : site;
	useEffect(() => {
		if (title) document.title = title;
	}, [title]);
}
