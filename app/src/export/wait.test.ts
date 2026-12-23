// The inline script of a published page (src/export/files.ts WAIT), run as the browser runs it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WAIT } from './files';

const script = /<script>([\s\S]*)<\/script>/.exec(WAIT)?.[1] ?? '';
const html = document.documentElement;
const answer = (status: number) => Promise.resolve({ status, body: null });

function run(shell: Promise<unknown>, resolve: Promise<unknown>) {
	window.__cms = { config: Promise.resolve({}), path: '/en', shell: shell as never, resolve: resolve as never };
	new Function(script)();
}

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	html.removeAttribute('data-cms-wait');
	delete window.__cms;
	delete window.__cmsShowSnapshot;
	document.getElementById('cms-app')?.remove();
});

describe("a published page's inline script", () => {
	it('hides the snapshot at once and keeps it hidden while the CMS answers in time', async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		document.body.insertAdjacentHTML('beforeend', '<div id="cms-app"></div>');
		run(answer(200), answer(200));
		expect(html.hasAttribute('data-cms-wait')).toBe(true);
		await vi.advanceTimersByTimeAsync(11_000);
		expect(html.hasAttribute('data-cms-wait')).toBe(true);
		expect(warn).not.toHaveBeenCalled();
	});

	it('shows the snapshot after 3 s without an answer, once, with a warning', async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		run(new Promise(() => undefined), new Promise(() => undefined));
		await vi.advanceTimersByTimeAsync(2900);
		expect(html.hasAttribute('data-cms-wait')).toBe(true);
		await vi.advanceTimersByTimeAsync(200);
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
		await vi.advanceTimersByTimeAsync(10_000);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith('osBase CMS: no answer from the CMS within 3 s: showing the page as published');
	});

	it('shows the snapshot at once when the CMS answers with an error', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		run(answer(200), answer(503));
		await Promise.resolve();
		await Promise.resolve();
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
	});

	it('shows the snapshot when the app has not started within 10 s', async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		run(answer(200), answer(200));
		await vi.advanceTimersByTimeAsync(10_000);
		expect(html.hasAttribute('data-cms-wait')).toBe(false);
		expect(warn).toHaveBeenCalledWith('osBase CMS: the app did not start within 10 s: showing the page as published');
	});
});
