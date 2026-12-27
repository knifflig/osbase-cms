import { describe, expect, it, vi } from 'vitest';
import type { Boot } from '@/boot/start';
import * as messages from '@/i18n/messages';
import { crumb, ok } from '@/test/cms';
import { views } from '@/views/registry';
import { createRouter } from '@/router/router';
import { init, lazyPrefetch } from './init';

describe('init', () => {
	it('starts the first view and the strings before the config and the shell have answered', async () => {
		window.history.replaceState(null, '', '/de/journal');
		const preload = vi.spyOn(views.entry, 'preload');
		const load = vi.spyOn(messages, 'loadMessages');
		const never = new Promise<never>(() => undefined);
		const boot: Boot = { config: never, naming: never, shell: never, resolve: Promise.resolve(ok((crumb.resolve as Record<string, unknown>)['/en/journal/sourdough-course/mix-the-dough'])), path: '/de/journal' };
		void init(boot, window);
		await vi.waitFor(() => expect(preload).toHaveBeenCalled());
		expect(load).toHaveBeenCalledWith('de');
	});
	it('loads link prefetching as its own chunk and keeps what was asked meanwhile', async () => {
		window.history.replaceState(null, '', '/en');
		document.body.innerHTML = '<a href="/en/journal"><span>J</span></a>';
		const prefetch = vi.fn(() => Promise.resolve());
		const p = lazyPrefetch(window, createRouter(window), prefetch);
		p.observe();
		await vi.waitFor(() => {
			document.querySelector('span')?.dispatchEvent(new Event('pointerover', { bubbles: true }));
			expect(prefetch).toHaveBeenCalledWith('/en/journal');
		});
		p.stop();
	});
});
