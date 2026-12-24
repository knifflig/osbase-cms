import { afterEach, describe, expect, it, vi } from 'vitest';
import { GIVE_UP_MS, settled, showSnapshot, swap, waitForPage, WAIT_MS } from './reveal';
import { WAIT } from '@/export/files';
import type { Router } from '@/router/router';

vi.mock('@/views/data', () => ({ reading: () => false }));

function page() {
	// the published page's CSS (its inline script is left out: these tests stand in for it)
	document.head.innerHTML = WAIT.replace(/<script>[\s\S]*<\/script>/, '');
	document.body.innerHTML = '<div id="cms-app"><h2 id="fresh">Fresh</h2></div><div id="root"><h2 id="fresh">Old</h2></div>';
	document.documentElement.setAttribute('data-cms-wait', '');
	return { app: document.getElementById('cms-app') as HTMLElement, snapshot: document.querySelector('#root') as HTMLElement };
}

const router = (anchor = '') => ({ location: () => ({ path: '/en', search: '', anchor, key: 'initial' }) }) as unknown as Router;

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	delete window.__cmsShowSnapshot;
	document.documentElement.removeAttribute('data-cms-wait');
	document.body.innerHTML = '';
	document.head.innerHTML = '';
});

describe('the waiting state of a published page', () => {
	it('settles only once no read, no file to sign and no placeholder is left', async () => {
		const { app } = page();
		app.insertAdjacentHTML('beforeend', '<div data-skeleton="body"></div>');
		let reads = 2;
		let signing = true;
		const done = vi.fn();
		void settled(window, app, { reading: () => reads-- > 0, signing: () => signing }).then(done);
		await new Promise((r) => setTimeout(r, 100));
		expect(done).not.toHaveBeenCalled();
		signing = false;
		app.querySelector('[data-skeleton]')?.remove();
		app.insertAdjacentHTML('beforeend', '<span data-media-pending=""></span>');
		await new Promise((r) => setTimeout(r, 100));
		expect(done).not.toHaveBeenCalled();
		app.querySelector('[data-media-pending]')?.remove();
		await vi.waitFor(() => expect(done).toHaveBeenCalledWith(true));
	});

	it('swaps the render in for the snapshot at once and goes to the anchor', () => {
		const { app, snapshot } = page();
		const scroll = vi.fn();
		(app.querySelector('h2') as HTMLElement).scrollIntoView = scroll;
		// laid out but invisible until the swap, and never hidden by an inline style
		expect(getComputedStyle(app).visibility).toBe('hidden');
		expect(getComputedStyle(app).position).toBe('absolute');
		swap(window, snapshot, app, router('fresh').location());
		expect(document.querySelectorAll('#root')).toHaveLength(1);
		expect(document.getElementById('root')).toBe(app);
		expect(app.getAttribute('style')).toBeNull();
		expect(getComputedStyle(app).visibility).not.toBe('hidden');
		expect(getComputedStyle(app).position).not.toBe('absolute');
		expect(document.body.textContent).toBe('Fresh');
		expect(document.documentElement.hasAttribute('data-cms-wait')).toBe(false);
		expect(scroll).toHaveBeenCalled();
	});

	it("shows the snapshot through the page's inline script, else by itself with a warning", () => {
		page();
		const inline = vi.fn();
		window.__cmsShowSnapshot = inline;
		showSnapshot(window, 'slow');
		expect(inline).toHaveBeenCalledWith('slow');
		expect(document.documentElement.hasAttribute('data-cms-wait')).toBe(true);
		delete window.__cmsShowSnapshot;
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		showSnapshot(window, 'slow');
		expect(document.documentElement.hasAttribute('data-cms-wait')).toBe(false);
		expect(warn).toHaveBeenCalledWith('osBase CMS: slow: showing the page as published');
	});

	it(`shows the snapshot when the page has not settled within ${WAIT_MS} ms, and the render once it has`, async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		const { app, snapshot } = page();
		const inline = vi.fn();
		window.__cmsShowSnapshot = inline;
		let show: () => void = () => undefined;
		const shown = new Promise<void>((r) => (show = r));
		const done = waitForPage(window, snapshot, app, router(), shown, () => false);
		vi.advanceTimersByTime(WAIT_MS);
		expect(inline).toHaveBeenCalledWith('the page did not settle within 3 s');
		expect(document.getElementById('root')).toBe(snapshot);
		vi.useRealTimers();
		show();
		await done;
		expect(document.getElementById('root')).toBe(app);
	});

	it('never shows the snapshot when the page settles in time', async () => {
		const { app, snapshot } = page();
		const inline = vi.fn();
		window.__cmsShowSnapshot = inline;
		await waitForPage(window, snapshot, app, router(), Promise.resolve(), () => false);
		await new Promise((r) => setTimeout(r, 10));
		expect(inline).not.toHaveBeenCalled();
		expect(snapshot.isConnected).toBe(false);
	});

	it(`counts the ${WAIT_MS} ms from the start of the page load (as the inline script does)`, async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
		const { app, snapshot } = page();
		const inline = vi.fn();
		window.__cmsShowSnapshot = inline;
		vi.advanceTimersByTime(2500);
		void waitForPage(window, snapshot, app, router(), new Promise(() => undefined), () => false);
		vi.advanceTimersByTime(600);
		expect(inline).toHaveBeenCalledWith('the page did not settle within 3 s');
	});

	it(`shows the render as it is when the page has not settled ${GIVE_UP_MS} ms after it was shown`, async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame'] });
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const { app, snapshot } = page();
		window.__cmsShowSnapshot = vi.fn();
		// an image that never comes
		app.insertAdjacentHTML('beforeend', '<span data-media-pending=""></span>');
		const done = waitForPage(window, snapshot, app, router(), Promise.resolve(), () => false);
		await vi.advanceTimersByTimeAsync(GIVE_UP_MS + 500);
		await done;
		expect(document.getElementById('root')).toBe(app);
		expect(snapshot.isConnected).toBe(false);
		expect(warn).toHaveBeenCalledWith(`osBase CMS: the page did not settle within ${GIVE_UP_MS / 1000} s: showing it as it is`);
	});

	it('waits for the mark of a lazy chunk that is still loading', async () => {
		const { app } = page();
		app.insertAdjacentHTML('beforeend', '<span hidden data-chunk-pending=""></span>');
		const done = vi.fn();
		void settled(window, app, { reading: () => false, signing: () => false }).then(done);
		await new Promise((r) => setTimeout(r, 100));
		expect(done).not.toHaveBeenCalled();
		app.querySelector('[data-chunk-pending]')?.remove();
		await vi.waitFor(() => expect(done).toHaveBeenCalledWith(true));
	});
});
