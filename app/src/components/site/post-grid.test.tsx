// A card without an image shows its text only: no empty frame, also next to cards that have one.
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'use-intl';
import { describe, expect, it, vi } from 'vitest';
import type { MediaRow } from '@/cms/schemas';
import en from '@/messages/en.json';
import { RouterContext } from '@/router/context';
import { createRouter } from '@/router/router';
import type { Card } from '@/views/cards';
import { PostGrid } from './post-grid';

// the image itself needs the CMS client; here only whether a frame is drawn counts
vi.mock('./cover', () => ({ Cover: () => <div data-cover /> }));

const router = createRouter(window);
const html = (node: ReactNode) => {
	const element = document.createElement('div');
	element.innerHTML = renderToStaticMarkup(
		<IntlProvider locale="en" messages={en}>
			<RouterContext value={router}>{node}</RouterContext>
		</IntlProvider>,
	);
	return element;
};

const image: MediaRow = { key: 'a/b.jpg', name: 'b.jpg', mime: 'image/jpeg', kind: 'image', alt: null, caption: null, credit: null, width: 800, height: 600, download: null, render: null, version: null };
const card = (path: string, withImage: boolean): Card => ({ path, title: path, description: null, date: null, category: null, postTitle: null, image: withImage ? image : undefined, imageAlt: '' });

describe('PostGrid', () => {
	it('draws no empty frame for a card without an image, also next to cards with one', () => {
		const grid = html(<PostGrid cards={[card('/en/a', true), card('/en/b', false), card('/en/c', false)]} />);
		const [a, b, c] = [...grid.querySelectorAll('article')];
		expect(a?.querySelector('[data-cover]')).not.toBeNull();
		expect(b?.querySelector('[data-cover]')).toBeNull();
		expect(c?.querySelector('[data-cover]')).toBeNull();
		expect(b?.querySelector('h2')?.textContent).toBe('/en/b');
	});

	it('draws no frame for a cover that is no image (e.g. a PDF)', () => {
		const pdf: Card = { ...card('/en/p', false), image: { ...image, key: 'a/b.pdf', mime: 'application/pdf', kind: 'file' } };
		const grid = html(<PostGrid cards={[card('/en/a', true), pdf]} />);
		expect(grid.querySelectorAll('[data-cover]').length).toBe(1);
	});

	it('draws no frame at all when no card has an image', () => {
		const grid = html(<PostGrid cards={[card('/en/a', false), card('/en/b', false)]} />);
		expect(grid.querySelectorAll('[data-cover]').length).toBe(0);
	});
});
