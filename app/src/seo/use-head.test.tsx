// The head follows the page resolved for the address, never the page kept on screen while the next
// address loads (a listing's title must not be written under the next page's canonical).
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import type { Resolved } from '@/cms/schemas';
import { RouterContext } from '@/router/context';
import { createRouter } from '@/router/router';
import { config, crumb, crumbShell, ok } from '@/test/cms';
import { useHead } from './use-head';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Head({ path, page }: { path: string; page: Resolved | null }) {
	useHead({ shell: crumbShell(), lang: 'en', path, page });
	return null;
}

describe('useHead', () => {
	it('waits for the page resolved for the address', async () => {
		const answers = crumb.resolve as Record<string, unknown>;
		const pages = createPages(config, { request: async (p: string) => ok(answers[p] ?? { kind: 'not-found' }) });
		initCms(config, crumbShell(), pages);
		const listing = await pages.load('/en/journal');
		const root = createRoot(document.createElement('div'));
		const router = createRouter(window);
		const render = (path: string, page: Resolved | null) => act(async () => root.render(<RouterContext value={router}><Head path={path} page={page} /></RouterContext>));
		await render('/en/journal', listing);
		await vi.waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://crumb.example/en/journal'));
		const title = document.title;
		// the next address is loading; the listing stays on screen
		const POST = '/en/journal/sourdough-course/mix-the-dough';
		await render(POST, listing);
		await new Promise((r) => setTimeout(r, 20));
		expect(document.title).toBe(title);
		expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://crumb.example/en/journal');
		const post = await pages.load(POST);
		await render(POST, post);
		await vi.waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://crumb.example${POST}`));
		expect(document.title).toContain('Mix the dough');
		act(() => root.unmount());
	});
});
