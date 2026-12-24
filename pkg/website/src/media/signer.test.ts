import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCms } from '@/cms/client';
import { createPages } from '@/cms/pages';
import { config, crumb, crumbShell, json, ok } from '@/test/cms';
import { signPagesEarly, signer } from './signer';

afterEach(() => vi.unstubAllGlobals());

describe('signing a page early', () => {
	it('signs the files of the page being opened when its answer arrives, before any view renders', async () => {
		const path = '/en/journal/sourdough-course/mix-the-dough';
		const answer = (crumb.resolve as unknown as Record<string, { media?: { key: string }[] }>)[path];
		const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
			expect(String(input)).toContain('/storage/v1/object/sign/');
			return json(paths.map((p) => ({ path: p, signedURL: `/object/sign/b/${p}?token=t` })));
		});
		vi.stubGlobal('fetch', fetchFn);
		window.history.replaceState(null, '', path);
		const pages = createPages(config, { request: async () => ok(answer) });
		initCms(config, crumbShell(), pages);
		signPagesEarly();
		// another page arriving (a prefetch) is not signed
		await pages.load('/en/journal');
		await new Promise((r) => setTimeout(r, 0));
		expect(fetchFn).not.toHaveBeenCalled();
		await pages.load(path);
		await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
		const key = answer?.media?.[0]?.key ?? '';
		await vi.waitFor(() => expect(signer().get(key)).toContain('token=t'));
	});
});
