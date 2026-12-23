// An author without a picture shows the name only: no empty round well in its place.
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RouterContext } from '@/router/context';
import { createRouter } from '@/router/router';
import { AuthorBox, People } from './people';

const router = createRouter(window);
const html = (node: ReactNode) => {
	const element = document.createElement('div');
	element.innerHTML = renderToStaticMarkup(<RouterContext value={router}>{node}</RouterContext>);
	return element;
};

describe('People and AuthorBox', () => {
	it('draw no picture well for an author without a picture, the name only', () => {
		const list = html(<People people={[{ title: 'Mia', path: '/en/authors/mia', image: undefined, description: null }, { title: 'Jo', path: null, image: undefined, description: null }]} />);
		const [mia, jo] = [...list.querySelectorAll('li')];
		expect(mia?.getAttribute('data-person')).toBe('name');
		expect(list.querySelector('.rounded-full, .bg-raised')).toBeNull();
		expect(mia?.textContent).toBe('Mia');
		expect(jo?.textContent).toBe('Jo');
		const box = html(<AuthorBox person={{ title: 'Mia', path: null, image: undefined, description: 'Bakes' }} label="Written by" />);
		expect(box.querySelector('.rounded-full, .bg-raised')).toBeNull();
		expect(box.textContent).toBe('Written byMiaBakes');
	});
});
