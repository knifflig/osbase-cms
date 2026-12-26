// The inline script of a published page (src/export/files.ts WAIT), run as the browser runs it.
import { API_2 } from '@/cms/naming';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WAIT } from './files';

const script = /<script>([\s\S]*)<\/script>/.exec(WAIT)?.[1] ?? '';
const html = document.documentElement;

function run() {
	new Function(script)();
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	html.removeAttribute('data-cms-wait');
	delete window.__cmsShowSnapshot;
});

describe("a published page's inline script", () => {
	it('hides the snapshot at once and shows it 3 s after the page load began, once, with a warning', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		run();
		expect(html.hasAttribute('data-cms-wait')).toBe(true);
		await vi.advanceTimersByTimeAsync(2900);
		expect(html.hasAttribute('data-cms-wait')).toBe(true);
		await vi.advanceTimersByTimeAsync(200);
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
		window.__cmsShowSnapshot?.('again');
		await vi.advanceTimersByTimeAsync(10_000);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith('osBase CMS: the page did not settle within 3 s: showing the page as published');
	});

	it('counts the 3 s from the start of the page load, not from when it runs', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		await vi.advanceTimersByTimeAsync(2000);
		run();
		await vi.advanceTimersByTimeAsync(1100);
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
	});

	it('shows the snapshot whatever held the app back: also when the CMS answered (a script that did not load)', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		window.__cms = { config: Promise.resolve({}), naming: Promise.resolve(API_2), path: '/en', shell: Promise.resolve({ status: 200 }) as never, resolve: Promise.resolve({ status: 200 }) as never };
		document.body.insertAdjacentHTML('beforeend', '<div id="cms-app"></div>');
		run();
		await vi.advanceTimersByTimeAsync(3100);
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
		delete window.__cms;
		document.getElementById('cms-app')?.remove();
	});

	it('leaves a page alone that the app has shown in time', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		run();
		// the app's swap (src/app/reveal.ts)
		html.removeAttribute('data-cms-wait');
		await vi.advanceTimersByTimeAsync(5000);
		expect(warn).not.toHaveBeenCalled();
	});
});
