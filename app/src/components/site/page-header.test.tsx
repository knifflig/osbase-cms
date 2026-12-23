import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { RouterContext } from '@/router/context';
import { createRouter } from '@/router/router';
import { TitleBlock, type HeaderCover } from './page-header';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const withCover: HeaderCover = { row: undefined, alt: '' };

describe('the cover slot beside the title', () => {
	it('animates only from the route right before it', async () => {
		window.history.replaceState(null, '', '/en/a');
		const router = createRouter(window);
		const stop = router.start();
		const element = document.createElement('div');
		const root = createRoot(element);
		const show = (path: string, cover: HeaderCover | 'none') =>
			act(async () => {
				if (router.location().path !== path) router.navigate(path);
				root.render(<RouterContext value={router}>{cover === 'none' ? <p>no title block</p> : <TitleBlock key={path} title={path} cover={cover} />}</RouterContext>);
			});
		const from = () => element.querySelector('[data-cover-block]')?.getAttribute('data-from') ?? null;
		await show('/en/a', withCover);
		expect(from()).toBeNull();
		// a post with a cover, then one without: the slot closes
		await show('/en/b', null);
		expect(from()).toBe('cover');
		await show('/en/c', withCover);
		expect(from()).toBe('empty');
		// a route without a title block in between: nothing to animate from
		await show('/en/d', 'none');
		await show('/en/e', null);
		expect(from()).toBeNull();
		root.unmount();
		stop();
	});

	it('without a cover draws no slot and no placeholder: only the text', async () => {
		window.history.replaceState(null, '', '/en/a');
		const router = createRouter(window);
		const element = document.createElement('div');
		const root = createRoot(element);
		await act(async () => root.render(<RouterContext value={router}><TitleBlock title="Bread" cover={null} /></RouterContext>));
		expect(element.querySelector('.cover-slot')).toBeNull();
		expect(element.querySelector('.bg-raised')).toBeNull();
		expect(element.querySelector('[data-cover-block="empty"] > .cover-text h1')?.textContent).toBe('Bread');
		root.unmount();
	});
});
