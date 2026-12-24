// The skeletons (src/app/skeletons.tsx): a page of a site without title blocks keeps its skeleton's
// layout when its shape is not known yet (a cold load), so nothing jumps when the page comes in.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { PageSkeleton } from './skeletons';
import type { Shape } from '@/cms/shapes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
	document.body.innerHTML = '';
});

function inner(shape: Shape, untitled: boolean): string {
	const element = document.createElement('div');
	document.body.append(element);
	const root = createRoot(element);
	act(() => root.render(<PageSkeleton shape={shape} untitled={untitled} />));
	const html = element.querySelector('[data-skeleton]')?.innerHTML ?? '';
	act(() => root.unmount());
	return html;
}

describe('the page skeleton', () => {
	it('of an unknown shape on a site without title blocks is the untitled page\'s', () => {
		expect(inner('generic', true)).toBe(inner('page', true));
	});

	it('of an unknown shape keeps its title placeholder when titles show', () => {
		expect(inner('generic', false)).not.toBe(inner('page', true));
		expect(inner('generic', false)).toContain('h-10');
	});
});
